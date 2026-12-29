-- One photo of a chain may stand for its other branches, always labelled as such (ADR-092).
alter table public.open_place_photos add column if not exists other_branch boolean not null default false;
