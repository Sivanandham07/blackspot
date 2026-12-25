create table public.reports (
  id bigint generated always as identity primary key,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  note text not null check (char_length(note) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select, insert on public.reports to anon;
create policy "read reports" on public.reports for select to anon using (true);
create policy "add reports" on public.reports for insert to anon with check (true);
