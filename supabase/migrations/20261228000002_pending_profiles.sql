-- A waiting friend request no longer opens the other person's profile (interests, settings).
-- Apply after the website that reads `request_people()` is live. Safe to run more than once.
create or replace function public.can_see_profile(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    target = auth.uid()
    or (
      not public.is_blocked_between(auth.uid(), target)
      and (
        exists (
          select 1 from friendships
          where status = 'accepted'
            and ((requester_id = auth.uid() and addressee_id = target)
              or (requester_id = target and addressee_id = auth.uid()))
        )
        or exists (
          select 1
          from group_members m1
          join groups g on g.id = m1.group_id
          left join group_members m2 on m2.group_id = g.id
          where (m1.user_id = auth.uid() or g.owner_id = auth.uid())
            and (m2.user_id = target or g.owner_id = target)
        )
      )
    )
  );
$$;
