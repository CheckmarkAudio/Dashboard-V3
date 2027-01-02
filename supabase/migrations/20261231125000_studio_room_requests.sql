-- A student receives a single-use request link, never a team account.
-- Only the studio-rooms service can read or change these rows.
create table public.studio_room_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  student_id uuid not null references public.education_students(id) on delete cascade,
  issued_by uuid not null references public.team_members(id) on delete cascade,
  token_digest text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  state text not null default 'invited' check (state in ('invited','requested','approved','declined')),
  room text check (room in ('Studio A','Studio B')),
  day date,
  start_min int,
  duration int,
  session_id uuid references public.sessions(id) on delete set null
);
create unique index one_open_room_request on public.studio_room_requests(team_id,student_id) where state in ('invited','requested');
alter table public.studio_room_requests enable row level security;
revoke all on public.studio_room_requests from public, anon, authenticated;
grant select, insert, update, delete on public.studio_room_requests to service_role;

-- Serialize competing quick reservations for the same team, date and room.
-- Existing sessions triggers handle sending a confirmed booking to Google.
create function public.reserve_studio_room(p_team uuid, p_member uuid, p_day date,
  p_room text, p_start int, p_duration int, p_request uuid default null)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_member team_members%rowtype;
  v_start time := time '00:00' + make_interval(mins=>p_start);
  v_end time := v_start + make_interval(mins=>p_duration);
  v_session uuid;
begin
  select * into strict v_member from team_members where id=p_member and team_id=p_team and status='active';
  if not (p_room in ('Studio A','Studio B') and p_duration in (30,60,90,120,180,240)
      and p_start between 0 and 1439 and p_start%30=0 and p_start+p_duration<1440
      and p_day+v_start > now() at time zone 'America/Denver'
      and exists (select 1 from studio_hours_of_operation where active
        and weekday=extract(dow from p_day) and open_time<=v_start and close_time>=v_end))
      or p_room is null or p_duration is null or p_start is null or p_day is null then
    raise exception 'Invalid studio time';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_team::text||p_day::text||p_room,0));
  if exists(select 1 from sessions where team_id=p_team and session_date=p_day
      and (room=p_room or nullif(trim(room),'') is null) and status<>'cancelled'
      and start_time<v_end and end_time>v_start) then
    raise exception 'That room is already booked';
  end if;
  if p_request is not null then
    if v_member.role not in ('admin','owner') then raise exception 'Staff review required'; end if;
    update studio_room_requests r set state='approved'
      where r.id=p_request and r.team_id=p_team and state='requested' and day=p_day
        and room=p_room and start_min=p_start and duration=p_duration
        and exists(select 1 from education_students s where s.id=r.student_id and s.team_id=p_team and s.status='active');
    if not found then raise exception 'Request unavailable'; end if;
  end if;
  insert into sessions(team_id,created_by,assigned_to,session_date,room,start_time,end_time,session_type,status,client_name)
    values(p_team,p_member,p_member,p_day,p_room,v_start,v_end,'recording','confirmed',
      case when p_request is null then 'Studio time' else 'Student practice' end)
    returning id into v_session;
  if p_request is not null then
    update studio_room_requests set session_id=v_session where id=p_request;
  end if;
  return v_session;
end $$;
revoke all on function public.reserve_studio_room(uuid,uuid,date,text,int,int,uuid) from public,anon,authenticated;
grant execute on function public.reserve_studio_room(uuid,uuid,date,text,int,int,uuid) to service_role;
