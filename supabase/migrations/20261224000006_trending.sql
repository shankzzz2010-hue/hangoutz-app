-- Trending on Explore (founder request 2026-12-18).
-- The places and public events the most different people hearted or saved in the last 30 days.
-- Only the order leaves the database: no counts and no names. An item needs at least 2 different
-- people, so one person can't make anything trend. SAMPLE rows and friends-only listings never
-- appear. Security definer because hearts and saves are otherwise private to their owners.
create or replace function public.trending_ids(p_limit int default 12)
returns table (kind text, id uuid)
language sql stable security definer set search_path = public as $$
  with recent as (
    select 'place'::text as kind, h.place_id as id, count(distinct h.user_id) as people,
           max(h.created_at) as latest
      from hearts h
      join places p on p.id = h.place_id
      where h.created_at > now() - interval '30 days'
        and p.status = 'active' and p.name not like 'SAMPLE%'
      group by h.place_id
    union all
    select 'event', op.opportunity_id, count(distinct op.user_id), max(op.updated_at)
      from opportunity_participation op
      join opportunities o on o.id = op.opportunity_id
      where op.updated_at > now() - interval '30 days'
        and op.state in ('saved', 'interested', 'registered', 'applied')
        and o.status = 'published' and o.type <> 'project' and o.title not like 'SAMPLE%'
        and o.audience = 'public'
        and (o.starts_on is null
             or coalesce(o.ends_on, o.starts_on) >= (now() at time zone 'Asia/Singapore')::date)
      group by op.opportunity_id
  )
  select r.kind, r.id from recent r
    where r.people >= 2
    order by r.people desc, r.latest desc, r.id
    limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

revoke all on function public.trending_ids(int) from public;
grant execute on function public.trending_ids(int) to anon, authenticated;
