-- DEVELOPMENT PROJECTS ONLY. Makes the 30 SAMPLE places visible so you can try the app
-- against a real Supabase project before any verified places exist.
-- Never run this on the production project: SAMPLE places are fictional.
update public.places set status = 'active' where name like 'SAMPLE · %';
