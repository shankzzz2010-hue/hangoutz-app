begin;
select tests.activate_samples(3);
update public.places set name = 'Trend one' where id = tests.place(1);
update public.places set name = 'Trend two' where id = tests.place(2);
create temp table tw (a uuid, b uuid, c uuid) on commit drop;
insert into tw select tests.make_user('trenda'), tests.make_user('trendb'), tests.make_user('trendc');
grant select on tw to anon, authenticated;
insert into public.hearts (user_id, place_id)
  select a, tests.place(1) from tw union all select b, tests.place(1) from tw
  union all select c, tests.place(2) from tw union all select a, tests.place(3) from tw
  union all select b, tests.place(3) from tw;
select tests.eq((select count(*) from public.trending_ids(10) t where t.id = tests.place(1)), 0, 'two people are not enough (v4: three)');
insert into public.hearts (user_id, place_id) select c, tests.place(1) from tw union all select c, tests.place(3) from tw;
-- place 3 is still a SAMPLE: never trends, however many hearts.
select tests.eq((select count(*) from public.trending_ids(10) t where t.id = tests.place(1)), 1, 'three people trend');
select tests.eq((select count(*) from public.trending_ids(10) t where t.id = tests.place(2)), 0, 'one person does not');
select tests.eq((select count(*) from public.trending_ids(10) t where t.id = tests.place(3)), 0, 'samples never trend');
select tests.as_anon();
select tests.eq((select count(*) from public.trending_ids(10) t where t.id = tests.place(1)), 1, 'anon can read the order');
select tests.as_owner();
select tests.ok(not exists (
  select 1 from information_schema.routines r
    join information_schema.parameters p on p.specific_name = r.specific_name
   where r.routine_name = 'trending_ids' and p.parameter_mode = 'OUT' and p.parameter_name not in ('kind', 'id')
), 'returns only kind and id, no counts');
rollback;
