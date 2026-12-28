-- Visits (ADR-090): anyone adds one, nobody reads them but the dashboard.
begin;
select tests.as_anon();
select count_visit('open', true);
select count_visit('open');
select count_visit('guest', true);
select tests.throws($$select count_visit('someone')$$, 'only the three we count', '22023');
select tests.throws($$select count_visit(null)$$, 'nor nothing', '22023');
select tests.throws($$select * from visit_days$$, 'the totals are not readable', '42501');
select tests.throws($$select app_stats_base('test-key')$$, 'nor the older numbers directly', '42501');
select tests.throws($$select app_stats('guess')$$, 'still no numbers for a guess', '42501');
select tests.as_owner();
insert into stats_links values (encode(sha256('test-key'), 'hex'));
insert into visit_days values ((now() at time zone 'Asia/Singapore')::date - 10, 'open', 5, 4);
select tests.as_anon();
select tests.eq((app_stats('test-key') #>> '{visits,open,ever}')::int, 5, 'every browser once');
select tests.eq((app_stats('test-key') #>> '{visits,open,new_7}')::int, 1, 'new this week');
select tests.eq((app_stats('test-key') #>> '{visits,open,today}')::int, 2, 'here today');
select tests.eq((app_stats('test-key') #>> '{visits,guest,ever}')::int, 1, 'guests');
select tests.eq((app_stats('test-key') #>> '{visits,guest_plan,ever}')::int, 0, 'none yet is nought');
select tests.eq(jsonb_array_length(app_stats('test-key') #> '{visits,open,days}'), 30, 'thirty days');
select tests.ok(app_stats('test-key') ? 'accounts', 'and everything it had before');
select tests.as_owner();
select tests.ok(has_function_privilege('anon', 'public.count_visit(text, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.app_stats_base(text)', 'execute'), 'the grants');
rollback;
