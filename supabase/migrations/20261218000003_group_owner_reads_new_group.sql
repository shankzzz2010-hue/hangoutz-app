-- Creating a group failed on a real Supabase project (ADR-041): the app inserts the group and reads
-- it back (insert ... returning), and the select policy's is_group_member() looks the owner up in
-- the groups table, where the row being inserted is not yet visible. The owner is now matched on
-- the row itself first. Who can see a group is unchanged: its owner and its members.
alter policy groups_select on public.groups using (owner_id = auth.uid() or public.is_group_member(id));
