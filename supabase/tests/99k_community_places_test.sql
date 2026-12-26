-- Community places: any signed-in user adds a missing place; it is live at once, deduplicated,
-- rate limited, and who added it stays private. Budget bands now run 0 to 5.
begin;
select tests.as_owner();
create temp table u on commit drop as select tests.make_user('placeadder') as adder;
grant select on u to anon, authenticated;

select tests.as_anon();
select tests.throws($$select public.add_place('Solace Studios', 'other', '3 Gateway Drive', '608532',
  1.334, 103.742, 'Jurong East', 'west', 2)$$, 'anon cannot add a place', '42501');

select tests.login((select adder from u));
create temp table added on commit drop as
  select public.add_place('Solace Studios', 'other', '3 Gateway Drive Westgate', '608532',
    1.3343, 103.7426, 'Jurong East', 'west', 2) as id;
grant select on added to authenticated;
select tests.ok(exists (select 1 from places p join added a on a.id = p.id
  where p.status = 'active' and p.source = 'community' and p.price_band = 2), 'live at once');
select tests.ok((select public.add_place('solace studios', 'other', '3 Gateway Drive', null,
  1.3344, 103.7427, 'Jurong East', 'west', 2)) = (select id from added), 'same place twice is one row');
select tests.throws($$select public.add_place('X', 'other', '1 Road', null, 1.3, 103.8,
  'Bishan', 'central', 1)$$, 'one-letter name refused', '22023');
select tests.throws($$select public.add_place('Somewhere', 'other', '1 Road', null, 3.1, 101.6,
  'Bishan', 'central', 1)$$, 'outside Singapore refused', '22023');
select tests.throws($$select public.add_place('Somewhere', 'other', '1 Road', null, 1.3, 103.8,
  'Bishan', 'central', 6)$$, 'price band 6 refused', '22023');
select tests.throws($$select public.add_place('Shit Cafe', 'cafe', '1 Road', null, 1.3, 103.8,
  'Bishan', 'central', 1)$$, 'profanity refused', '22023');
select tests.throws('select * from place_additions', 'who added it is private', '42501');

select tests.as_owner();
select tests.ok(exists (select 1 from place_additions where added_by = (select adder from u)),
  'the adder is recorded for moderation');
insert into place_additions (place_id, added_by)
  select p.id, (select adder from u) from places p
  where p.id not in (select place_id from place_additions) limit 9;
select tests.login((select adder from u));
select tests.throws($$select public.add_place('Eleventh Place', 'cafe', '1 Road', null, 1.31, 103.81,
  'Bishan', 'central', 1)$$, 'ten a day', '54000');

select tests.as_owner();
select tests.ok(has_function_privilege('authenticated',
  'public.add_place(text,text,text,text,double precision,double precision,text,text,int)', 'execute'),
  'signed-in users may call add_place');
rollback;
