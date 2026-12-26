-- After-visit answers (migration 20261229000001): private rows, counts only when three agree.
begin;
select tests.as_owner();
select tests.activate_samples(3);
create temp table u on commit drop as
  select n, tests.make_user('va_' || n) as id from generate_series(1, 5) n;
grant select on u to authenticated, anon, service_role;
insert into visits (user_id, place_id) select id, tests.place(1) from u where n <= 4;

select tests.login((select id from u where n = 5));
select tests.throws(format('select answer_visit(''crowded'', true, true, %L)', tests.place(1)),
  'someone who has not been cannot answer', '42501');
select tests.throws($$select answer_visit('crowded', true, true, null, 'ChIJnotmyplan0001')$$,
  'nor for a Google place in no plan of theirs', '42501');

do $$ declare r record; begin
  for r in select id, n from u where n <= 2 loop
    perform tests.login(r.id);
    perform answer_visit('crowded', true, true, tests.place(1));
  end loop;
end $$;
select tests.eq((select count(*) from people_say(array[tests.place(1)])), 0, 'two people are not enough to say anything');
select tests.eq((select count(*) from visit_answers), 1, 'a person sees only their own answer');
select tests.throws(format('insert into visit_answers (user_id, place_id, question, answer, weekend) values (%L, %L, ''queue'', true, true)',
  (select id from u where n = 2), tests.place(1)), 'no writing round the function', '42501');

select tests.login((select id from u where n = 3));
select answer_visit('crowded', true, true, tests.place(1));
select answer_visit('crowded', true, true, tests.place(1));
select tests.eq((select people from people_say(array[tests.place(1)])), 3, 'three people agree; answering twice counts once');
select tests.eq((select yes from people_say(array[tests.place(1)]) where weekend), 3, 'all said yes, for weekends');
select tests.eq((select count(*) from people_say(array[tests.place(1)]) where not weekend), 0, 'and nothing is said about weekdays');
select tests.throws(format('select answer_visit(''smelly'', true, true, %L)', tests.place(1)), 'only the questions we ask', '23514');
select tests.throws(format('select answer_visit(''crowded'', true, true, %L, ''ChIJabcdefghij'')', tests.place(1)), 'one place at a time', '22023');
select tests.ok(export_my_data() ? 'after_visit_answers' and export_my_data() ? 'planner_choices', 'the data download covers it, and what came before');
delete from visit_answers;
select tests.as_owner();
select tests.eq((select count(*) from visit_answers), 2, 'a person can delete their own answer and nobody else''s');

select tests.as_anon();
select tests.throws('select * from visit_answers', 'visitors read no answers', '42501');
select tests.throws('select * from people_say()', 'or counts', '42501');
rollback;
