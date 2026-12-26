begin;
create or replace function tests.eq(actual text, expected text, msg text) returns void language plpgsql as $$
begin
  perform tests.ok(actual is not distinct from expected, msg || ' (got ' || coalesce(actual, 'null') || ')');
end $$;
select tests.eq(public.licence_from_credit('Jo, CC BY-SA 4.0, via Wikimedia Commons'), 'CC BY-SA 4.0', 'by-sa');
select tests.eq(public.licence_from_credit('Jo, CC BY 2.0, via Wikimedia Commons'), 'CC BY 2.0', 'by');
select tests.eq(public.licence_from_credit('Jo, CC0, via Wikimedia Commons'), 'CC0', 'cc0');
select tests.eq(public.licence_from_credit('Public domain, via Wikimedia Commons'), 'Public domain', 'pd');
select tests.ok(public.licence_from_credit('Photo by the organiser') is null, 'unknown stays null');
select tests.ok(public.licence_from_credit(null) is null, 'null credit');
select tests.ok(has_column_privilege('anon', 'public.places', 'photo_licence', 'select'), 'anon reads licence');
rollback;
