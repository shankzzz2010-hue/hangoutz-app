-- Storage bucket, realtime publication and analytics views.
-- Each block checks that the Supabase-provided schema exists, so the same migrations also run
-- on plain Postgres in CI (see supabase/tests/README.md).

-- Place photos: public read (CDN), admins write. Our own or licensed photos only.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('place-photos', 'place-photos', true, 5242880,
            array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;

    execute $p$
      create policy place_photos_admin_insert on storage.objects for insert to authenticated
        with check (bucket_id = 'place-photos' and public.is_admin())
    $p$;
    execute $p$
      create policy place_photos_admin_update on storage.objects for update to authenticated
        using (bucket_id = 'place-photos' and public.is_admin())
    $p$;
    execute $p$
      create policy place_photos_admin_delete on storage.objects for delete to authenticated
        using (bucket_id = 'place-photos' and public.is_admin())
    $p$;
  end if;
end;
$$;

-- Live tallies: the creator's app subscribes to votes/plan_voters/plans changes. Realtime
-- respects RLS, so only plan participants receive rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.votes, public.plan_voters, public.plans;
  end if;
end;
$$;

-- Analytics (spec section 9). A separate schema that the API does not expose; admins read it
-- through admin_stats(), or anyone with database access through the SQL editor.
create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;

create or replace view analytics.weekly_plans as
select date_trunc('week', p.created_at at time zone 'Asia/Singapore')::date as week,
       count(*) as plans_created,
       count(*) filter (where p.status = 'locked') as plans_locked,
       round(100.0 * count(*) filter (where p.status = 'locked') / nullif(count(*), 0), 1)
         as pct_locked
from public.plans p
group by 1
order by 1 desc;

create or replace view analytics.votes_per_plan as
select date_trunc('week', p.created_at at time zone 'Asia/Singapore')::date as week,
       percentile_cont(0.5) within group (order by coalesce(v.voters, 0)) as median_voters,
       round(avg(coalesce(v.voters, 0)), 2) as mean_voters
from public.plans p
left join (select plan_id, count(*) as voters from public.plan_voters group by plan_id) v
  on v.plan_id = p.id
group by 1
order by 1 desc;

-- Guest -> signup conversion: guest voters (events) vs. guests who later claimed.
create or replace view analytics.guest_conversion as
select date_trunc('week', e.created_at at time zone 'Asia/Singapore')::date as week,
       count(*) filter (where e.name = 'guest_voter_joined') as guest_voters,
       count(*) filter (where e.name = 'guest_claimed') as guests_claimed,
       round(100.0 * count(*) filter (where e.name = 'guest_claimed')
             / nullif(count(*) filter (where e.name = 'guest_voter_joined'), 0), 1)
         as pct_converted
from public.events e
group by 1
order by 1 desc;

create or replace function public.admin_stats(p_weeks int default 12)
returns jsonb language plpgsql stable security definer set search_path = public, analytics as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'weekly_plans', (select coalesce(jsonb_agg(w), '[]') from
                       (select * from analytics.weekly_plans limit p_weeks) w),
    'votes_per_plan', (select coalesce(jsonb_agg(v), '[]') from
                       (select * from analytics.votes_per_plan limit p_weeks) v),
    'guest_conversion', (select coalesce(jsonb_agg(g), '[]') from
                       (select * from analytics.guest_conversion limit p_weeks) g),
    'totals', jsonb_build_object(
      'users', (select count(*) from profiles),
      'active_places', (select count(*) from places where status = 'active'),
      'open_reports', (select count(*) from reports where not resolved),
      'stale_places', (select count(*) from places
                       where status = 'active'
                         and (last_verified_at is null
                              or last_verified_at < current_date - 90))
    )
  );
end;
$$;
revoke execute on function public.admin_stats(int) from public, anon;
grant execute on function public.admin_stats(int) to authenticated;
