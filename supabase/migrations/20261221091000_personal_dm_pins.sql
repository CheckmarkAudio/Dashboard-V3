begin;
create table public.dm_pins (
  user_id uuid not null default auth.uid(),
  channel_id uuid not null,
  pinned_at timestamptz not null default now(),
  primary key (user_id, channel_id),
  foreign key (channel_id,user_id) references public.chat_channel_members(channel_id,user_id) on delete cascade
);
alter table public.dm_pins enable row level security;
revoke all on public.dm_pins from public, anon, authenticated;
grant select, delete on public.dm_pins to authenticated;
grant insert(channel_id) on public.dm_pins to authenticated;
create policy personal_pins on public.dm_pins for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
commit;
