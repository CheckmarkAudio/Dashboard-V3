-- One private transport per project. Access follows projects_team_select,
-- with active membership checked on every read, send, mention and reaction.
begin;
create table public.project_chats (
  project_id uuid primary key references public.projects(id) on delete cascade,
  channel_id uuid unique not null references public.chat_channels(id) on delete cascade
);
alter table public.project_chats enable row level security;
revoke all on public.project_chats from public, anon, authenticated;

-- No DM roster entries: project rooms stay out of get_dm_threads.
create or replace function public.is_channel_member(p_channel uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_channel_members m
    where m.channel_id = p_channel and m.user_id = p_uid
  ) or exists (
    select 1 from public.project_chats pc
    join public.projects p on p.id = pc.project_id
    join public.team_members tm on tm.team_id = p.team_id
    where pc.channel_id = p_channel and tm.id = p_uid and tm.status = 'active'
      and p.status <> 'archived' and p.team_id = public.get_my_team_id()
  )
$$;

create function public.open_project_chat(p_project_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  room uuid;
  token text;
begin
  -- Serialize simultaneous first opens and never adopt an existing room by name.
  perform 1 from public.projects p
    join public.team_members tm on tm.team_id = p.team_id
    where p.id = p_project_id and p.status <> 'archived'
      and tm.id = auth.uid() and tm.status = 'active' and p.team_id = public.get_my_team_id()
    for update of p;
  if not found then raise exception 'Project unavailable' using errcode = '42501'; end if;
  select channel_id into room from public.project_chats where project_id = p_project_id;
  if room is null then
    token := 'prj-' || replace(p_project_id::text, '-', '');
    insert into public.chat_channels(name,slug,kind,created_by)
      values ('grp-' || replace(gen_random_uuid()::text,'-',''),token,'group',auth.uid()::text)
      returning id into room;
    insert into public.project_chats(project_id,channel_id) values (p_project_id,room);
  end if;
  return room;
end
$$;
revoke all on function public.open_project_chat(uuid) from public, anon;
grant execute on function public.open_project_chat(uuid) to authenticated;
commit;
