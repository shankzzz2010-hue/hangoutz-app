-- Open places whose spot nothing official could settle (ADR-095): shown, and said so on their page.
alter table public.open_places add column if not exists pin_doubted boolean not null default false;
grant select (pin_doubted) on public.open_places to anon, authenticated;
