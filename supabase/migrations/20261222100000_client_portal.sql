-- Internal tables are inaccessible through the Data API. Only the gateway can
-- invoke the fixed, operation-specific projections below. No studio auth users
-- are created when clients sign in.
begin;
create schema client_portal;
revoke all on schema client_portal from public,anon,authenticated;
set local search_path=client_portal,public,pg_catalog;

create table accounts (
  client uuid primary key references public.clients on delete cascade,
  email text unique, principal uuid unique, invited_at timestamptz, expires timestamptz,
  engineers uuid[] not null default '{}', revoked boolean not null default true
);
create table challenges (
  digest text primary key, client uuid not null references accounts on delete cascade,
  issued timestamptz not null default now(), expires timestamptz not null default now()+interval '10 minutes'
);
create table logins (
  digest text primary key, client uuid not null references accounts on delete cascade,
  expires timestamptz not null
);
create table works (
  id uuid primary key default gen_random_uuid(), client uuid not null references accounts,
  client_created boolean not null, title text not null check (btrim(title)<>''), workspace uuid references public.projects on delete set null,
  created timestamptz default now()
);
create table notes (
  id uuid primary key default gen_random_uuid(),client uuid not null references accounts,
  author uuid, body text not null check(btrim(body)<>''), created timestamptz default now()
);
create table requests (
  id uuid primary key, client uuid not null references accounts, engineer uuid not null,
  kind text not null check(kind in ('book','change','cancel')),
  service text not null check(service in ('Recording','Mixing','Mastering','Consultation','Music lesson')),
  day date not null, starts time not null, minutes integer not null, room text not null,
  message text, status text not null default 'requested' check(status in ('requested','proposed','confirmed','declined','withdrawn')),
  booking uuid, original jsonb, created timestamptz default now()
);
create unique index one_change on requests(booking) where status in ('requested','proposed');
create index requests_client on requests(client);
create table deliveries (
  id uuid primary key,work uuid not null references works,version bigint not null,
  kind text not null check(kind in ('Mix','Master','Stems','Other')),
  downloads boolean not null, message text, created timestamptz default now(),
  withdrawn boolean not null default false,unique(work,version)
);
create table files (
  id uuid primary key,work uuid not null references works, label text not null check(btrim(label)<>''),
  incoming boolean not null, uploader uuid not null, bytes bigint not null check(bytes>0),
  state text not null default 'uploading' check(state in ('uploading','pending','processing','ready','blocked','missing')),
  cursor_id text, received bigint not null default 0, path text not null unique,
  revision text, provider_id text, preview text, lease uuid, lease_until timestamptz,
  delivery uuid references deliveries, seen boolean not null default false, created timestamptz default now()
);
create index files_work on files(work);
create table events (
  id uuid primary key default gen_random_uuid(), client uuid not null references accounts,
  actor uuid, label text not null, created timestamptz default now()
);
create table mail (
  id uuid primary key default gen_random_uuid(),client uuid not null references accounts,
  address text not null, subject text not null, attempts int default 0,
  retry_at timestamptz not null default now(), sent timestamptz
);
-- Signed, append-only time ledger. Money is a receipt, never a rate calculation.
create table credits (
  id uuid primary key, client uuid not null references accounts,
  actor uuid not null, minutes integer not null check(minutes<>0),
  paid_cents integer check(paid_cents is null or (paid_cents>=0 and minutes>0)), reason text not null check(btrim(reason)<>''),
  created timestamptz not null default clock_timestamp()
);
create index credits_by_client on credits(client,created desc);
create table tickets (
  digest text primary key, actor uuid not null, client uuid not null, file uuid not null, expires timestamptz not null
);
do $$ declare n text; begin
  foreach n in array array['accounts','challenges','logins','works','notes','requests','deliveries','files','events','mail','credits','tickets'] loop
    execute format('alter table client_portal.%I enable row level security',n);
  end loop;
end $$;

-- A changed contact address or archive suspends access immediately. Restoring
-- a contact never restores existing credentials or queued emails.
create function disable_account() returns trigger language plpgsql security definer
set search_path=pg_catalog,client_portal as $$
begin
  if new.archived or lower(btrim(old.email)) is distinct from lower(btrim(new.email)) then
    update accounts set revoked=true,principal=null,email=null where client=new.id;
    delete from logins where client=new.id;
    delete from mail where client=new.id and sent is null;
  end if;
  return new;
end $$;
create trigger portal_contact_change after update of archived,email on public.clients
  for each row execute function disable_account();

-- Serialize competing calendar writes, including edits made from the old UI.
-- Preserve deliberate internal overrides except when a portal slot is involved.
create function protect_slot() returns trigger language plpgsql security definer
set search_path=pg_catalog,client_portal as $$
declare portal_slot boolean;
begin
  if new.status='cancelled' or new.team_id is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.team_id::text || (new.session_date-date '2000-01-01')::text,0));
  portal_slot := exists(select 1 from requests where booking=new.id and status='confirmed');
  if exists(select 1 from public.sessions s
    where s.team_id=new.team_id and s.id<>new.id and s.status<>'cancelled' and s.session_date=new.session_date
      and s.start_time<new.end_time and s.end_time>new.start_time
      and (s.assigned_to=new.assigned_to or (s.room=new.room and s.room in ('Studio A','Studio B')))
      and (portal_slot or exists(select 1 from requests r where r.booking=s.id and r.status='confirmed')))
    then raise exception 'That time has just been booked. Choose another time.'; end if;
  return new;
end $$;
create trigger portal_slot before insert or update of team_id,session_date,start_time,end_time,room,status,assigned_to on public.sessions
  for each row execute function protect_slot();

create function free_slots(t uuid, e uuid, day_ date, mins integer, except_id uuid)
returns table(at_time time,studio text) language sql stable set search_path=pg_catalog as $$
  select start_at::time, location from generate_series(day_+time '09:00',
    day_+time '22:00'-make_interval(mins=>mins), interval '30 minutes') start_at
    cross join (values ('Studio A'), ('Studio B')) rooms(location)
  where mins between 30 and 480 and mins%30=0 and (start_at at time zone 'America/Denver')>now()
    and not exists(select from public.sessions s where s.team_id=t and s.session_date=day_
      and s.id is distinct from except_id and s.status<>'cancelled' and (s.room=location or s.assigned_to=e)
      and s.start_time<(start_at+make_interval(mins=>mins))::time and s.end_time>start_at::time)
$$;

create function schedule_snapshot(s public.sessions) returns jsonb language sql stable set search_path=pg_catalog as $$
  select jsonb_build_array(s.client_id,s.assigned_to,s.session_date,s.start_time,s.end_time,s.status,s.room)
$$;

create function booking_action(op text, cid uuid, team uuid, actor uuid, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog,client_portal as $$
<<selected>>
declare
  r requests; old_session public.sessions; is_staff boolean:=actor is not null;
  target uuid:=(p->>'id')::uuid; engineer uuid:=(p->>'engineer')::uuid;
  on_day date:=(p->>'day')::date; duration integer:=(p->>'minutes')::integer;
  slot time:=(p->>'starts')::time; room_ text; exclude_id uuid:=(p->>'booking')::uuid;
  kind_ text:=coalesce(p->>'kind','book'); label_ text; result jsonb; service_ text:=p->>'service';
begin
  if op='slots' and (kind_ is distinct from 'book') then raise exception 'Choose a valid slot'; end if;
  if op in ('decide','accept','withdraw','propose') then
    select * into strict r from requests where id=target and client=cid for update;
    if r.status not in ('requested','proposed') then return jsonb_build_object('id',r.id,'status',r.status,'booking',r.booking); end if;
    if op in ('decide','propose') and
       (actor is distinct from r.engineer or not exists(
         select from accounts a where a.client=cid and actor=any(a.engineers)
       )) then raise exception 'Only the assigned engineer for this request can respond.'; end if;
    if op='withdraw' and is_staff then raise exception 'Only the client can withdraw a request.'; end if;
    if op='withdraw' or (op='decide' and p->>'decision'='decline' and is_staff) then
      update requests set status=case when op='withdraw' then 'withdrawn' else 'declined' end where id=target
        returning * into r;
    else
      if op='propose' then
        if not is_staff or engineer is distinct from r.engineer or r.kind='cancel' then raise exception 'Cannot propose that change'; end if;
      elsif (op='decide' and is_staff and r.status='requested' and p->>'decision'='confirm')
          or (op='accept' and not is_staff and r.status='proposed') then
        engineer:=r.engineer; on_day:=r.day; duration:=r.minutes; slot:=r.starts;
      else raise exception 'This request needs a response from the other person.'; end if;
      exclude_id:=r.booking; kind_:=r.kind;
    end if;
  elsif op not in ('slots','request') then raise exception 'Unknown booking operation';
  end if;
  if r.status is null or r.status in ('requested','proposed') then
    if kind_<>'book' or (op='slots' and exclude_id is not null) then
      select * into strict old_session from public.sessions s where s.id=exclude_id and s.team_id=team
        and s.client_id=cid and s.status in ('confirmed','pending')
        and (s.session_date+s.start_time) at time zone 'America/Denver'>now() for update;
      if r.id is not null and r.original is distinct from schedule_snapshot(old_session)
        then raise exception 'The session has changed. Withdraw this request and start again.'; end if;
      if kind_='cancel' then
        on_day:=old_session.session_date; slot:=old_session.start_time; engineer:=old_session.assigned_to;
        duration:=extract(epoch from old_session.end_time-old_session.start_time)/60;
        room_:=old_session.room;
      end if;
      service_:=case old_session.session_type when 'lesson' then 'Music lesson' when 'meeting' then 'Consultation'
        when 'mixing' then 'Mixing' else 'Recording' end;
    else exclude_id:=null; end if;
    if kind_<>'cancel' then
      if not exists(select from accounts a join public.team_members m on m.id=any(a.engineers)
        where a.client=cid and m.id=engineer and m.status='active' and m.team_id=team)
        then raise exception 'Choose an assigned engineer.'; end if;
      if duration is null or duration not between 30 and 480 or duration%30<>0
         or on_day is null or on_day>current_date+366 or on_day<current_date-1
         then raise exception 'Choose a future day and a valid duration.'; end if;
      if op='slots' then
        select coalesce(jsonb_agg(distinct to_char(at_time,'HH24:MI') order by to_char(at_time,'HH24:MI')),'[]')
          into result from free_slots(team,engineer,on_day,duration,exclude_id);
        return result;
      end if;
      perform pg_advisory_xact_lock(hashtextextended(team::text || (on_day-date '2000-01-01')::text,0));
      select studio into room_ from free_slots(team,engineer,on_day,duration,exclude_id)
        where at_time=slot order by (studio=r.room) desc,studio limit 1;
      if room_ is null then raise exception 'Time unavailable. Choose a different time.'; end if;
    end if;
    if op='request' then
      if kind_='cancel' and (engineer is null or room_ is null) then
        raise exception 'Contact the studio to cancel this unassigned session.';
      end if;
      insert into requests(id,client,engineer,kind,service,day,starts,minutes,room,message,booking,original)
      values(target,cid,engineer,kind_,service_,on_day,slot,duration,room_,p->>'message',exclude_id,schedule_snapshot(old_session))
      returning * into r;
    elsif op='propose' then
      update requests set status='proposed',engineer=selected.engineer,day=on_day,starts=slot,minutes=duration,room=room_
        where id=target returning * into r;
    elsif op='accept' then
      -- A client agreeing to a proposed time returns it to the engineer's inbox.
      update requests set status='requested' where id=target returning * into r;
    elsif op='decide' and actor=r.engineer and p->>'decision'='confirm' then
      update requests set status='confirmed',booking=coalesce(booking,gen_random_uuid()) where id=target returning * into r;
      if kind_='book' then
        insert into public.sessions(id,team_id,client_id,client_name,session_date,start_time,end_time,
          session_type,room,assigned_to,status,created_by)
        select r.booking,team,cid,c.name,on_day,slot,slot+make_interval(mins=>duration),
          case r.service when 'Recording' then 'recording' when 'Consultation' then 'meeting'
            when 'Music lesson' then 'lesson' else 'mixing' end,room_,engineer,'confirmed',actor
          from public.clients c where c.id=cid;
      elsif kind_='cancel' then
        update public.sessions set status='cancelled' where id=exclude_id;
      else
        update public.sessions set session_date=on_day,start_time=slot,end_time=slot+make_interval(mins=>duration),
          room=room_,assigned_to=selected.engineer,status='confirmed' where id=exclude_id;
      end if;
    end if;
  end if;
  label_:='Session '||case r.kind when 'cancel' then 'cancellation' when 'change' then 'change' else 'booking' end||' • '||r.status||' • '||to_char(r.day,'Mon DD, YYYY')||' at '||to_char(r.starts,'HH12:MI AM')||' MT';
  insert into events(client,actor,label) values(cid,actor,label_);
  if is_staff or r.status='confirmed' then
    insert into mail(client,address,subject) select cid,email,label_ from accounts where client=cid and not revoked;
  end if;
  return jsonb_build_object('id',r.id,'status',r.status,'booking',r.booking);
end $$;

create function overview(cid uuid, staff boolean) returns jsonb language sql stable
set search_path=pg_catalog,client_portal as $$
  select jsonb_build_object(
    'name',c.name,'client',cid,
    'balanceMinutes', (select coalesce(sum(minutes),0) from credits where client=cid),
    'credits',coalesce((select jsonb_agg(
      jsonb_build_object('id',l.id,'created',l.created,'minutes',l.minutes,'reason',l.reason)
      || case when staff then jsonb_build_object('paidCents',l.paid_cents,'author',m.display_name) else '{}'::jsonb end
      order by l.created desc) from credits l left join public.team_members m on m.id=l.actor and m.team_id=c.team_id
      where l.client=cid),'[]'),

    'engineers',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',display_name) order by display_name)
      from public.team_members where team_id=c.team_id and id=any(a.engineers) and status='active'),'[]'),
    'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'day',s.session_date,
       'starts',to_char(s.start_time,'HH24:MI'),'ends',to_char(s.end_time,'HH24:MI'),'room',s.room,
       'service',coalesce((select r.service from requests r where r.booking=s.id and r.kind='book'),initcap(s.session_type)),
       'engineer',m.display_name,'status',s.status) order by s.session_date,s.start_time)
       from public.sessions s left join public.team_members m on m.id=s.assigned_to and m.team_id=c.team_id
       where s.client_id=cid and s.team_id=c.team_id),'[]'),
    'requests',coalesce((select jsonb_agg(to_jsonb(r)-'original' order by r.created desc)
      from requests r where r.client=cid and r.status in ('requested','proposed')),'[]'),
    'works',coalesce((select jsonb_agg((to_jsonb(w)-'workspace') ||
      jsonb_build_object('workspace',case when staff then w.workspace end) order by w.created desc)
      from works w where w.client=cid and (staff or w.client_created or exists(select from files f left join deliveries d on f.delivery=d.id
        where f.work=w.id and (f.incoming or not d.withdrawn)))),'[]'),
    'files',coalesce((select jsonb_agg(jsonb_build_object(
      'id',f.id,'work',f.work,'label',f.label,'created',coalesce(d.created,f.created),
      'state',f.state,'incoming',f.incoming,'preview',f.preview is not null,
      'downloads',f.incoming or coalesce(d.downloads,false),'kind',d.kind,'version',d.version,
      'message',d.message,'delivery',d.id,'withdrawn',d.withdrawn,'seen',f.seen,'bytes',f.bytes)
      order by coalesce(d.created,f.created) desc)
      from works w join files f on f.work=w.id left join deliveries d on d.id=f.delivery
      where w.client=cid and f.state<>'uploading' and (staff or f.incoming or not d.withdrawn)),'[]')
  ) || case when staff then jsonb_build_object(
    'email',c.email,'phone',c.phone,'access',case when a.revoked then 'Off' when a.principal is not null then 'Active'
      when a.expires<now() then 'Expired' else 'Invited' end,
    'notes',coalesce((select jsonb_agg(to_jsonb(n) order by n.created desc) from notes n where n.client=cid),'[]'),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.created desc)
      from (select * from events where client=cid order by created desc limit 100) e),'[]'),
    'mailErrors',(select count(*) from mail where client=cid and sent is null and attempts>=5)
  ) else '{}'::jsonb end
  from accounts a join public.clients c on c.id=a.client where a.client=cid
$$;

-- Internal jobs are leased, retries cannot apply an earlier result.
create function jobs(op text,p jsonb) returns jsonb language plpgsql
set search_path=pg_catalog,client_portal as $$
declare f files; job mail; cid uuid;
begin
  if op='mailJob' then
    delete from challenges where expires<=now();
    delete from logins where expires<=now();
    delete from tickets where expires<=now();
    select m.* into job from mail m join accounts a on a.client=m.client
      where m.sent is null and not a.revoked and a.email=m.address and (a.principal is not null or a.expires>now())
        and m.attempts<5 and m.retry_at<=now() order by m.retry_at limit 1 for update of m skip locked;
    if not found then return null; end if;
    update mail set attempts=attempts+1,retry_at=now()+interval '5 minutes' where id=job.id;
    return to_jsonb(job);
  elsif op='mailed' then
    update mail set sent=now() where id=(p->>'id')::uuid;
  elsif op='scanJob' then
    select * into f from files where state='pending' or (state='processing' and lease_until<now())
      order by created limit 1 for update skip locked;
    if not found then return null; end if;
    update files set state='processing',lease=gen_random_uuid(),lease_until=now()+interval '90 minutes'
      where id=f.id returning * into f;
    return to_jsonb(f);
  elsif op='scanned' then
    update files set state=case when p->>'result'='ready' then 'ready' else 'blocked' end,
      preview=case when p->>'result'='ready' then p->>'preview' end,lease=null
      where id=(p->>'id')::uuid and state='processing' and lease=(p->>'lease')::uuid returning * into strict f;
    select client into cid from works where id=f.work;
    insert into events(client,actor,label) values(cid,f.uploader,f.label||' • '||f.state);
  end if;
  return '{}'::jsonb;
end $$;

create function file_action(op text,cid uuid,actor uuid,p jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,client_portal as $$
declare
  f files; w works; d deliveries; item uuid:=(p->>'id')::uuid;
  ids uuid[]; num int; staff boolean:=actor is not null; uid_ uuid:=coalesce(actor,cid);
begin
  if op='start' then
    select * into strict w from works where id=(p->>'work')::uuid and client=cid;
    if not staff and not w.client_created and not exists(
      select from files fx left join deliveries dx on dx.id=fx.delivery where fx.work=w.id and (fx.incoming or not dx.withdrawn))
      then raise exception 'Project not available'; end if;
    insert into files(id,work,label,incoming,uploader,bytes,path)
      values(item,w.id,p->>'label',not staff,uid_,(p->>'bytes')::bigint,
         '/'||cid||'/'||w.id||case when staff then '/Working/' else '/Incoming/' end||item||'/'||(p->>'filename'))
      on conflict (id) do nothing;
  elsif op='publish' then
    if not staff or not exists(select from accounts where client=cid and email=lower(btrim(p->>'recipient')) and not revoked and (principal is not null or expires>now()))
      then raise exception 'Invite this client before sending.'; end if;
    select * into strict w from works where id=(p->>'work')::uuid and client=cid for update;
    ids:=array(select jsonb_array_elements_text(p->'files')::uuid);
    if cardinality(ids)=0 then raise exception 'Select a file.'; end if;
    insert into deliveries(id,work,version,kind,downloads,message)
      values(item,w.id,1+(select count(*) from deliveries where work=w.id),p->>'kind',(p->>'downloads')::boolean,p->>'message')
      returning * into d;
    update files set delivery=d.id where id=any(ids) and work=w.id and not incoming and state='ready'
      and delivery is null and (d.downloads or preview is not null);
    get diagnostics num = row_count;
    if num<>cardinality(ids) then raise exception 'Check the files. Listen only requires an audio preview for every file.'; end if;
    insert into events(client,actor,label) values(cid,actor,'Sent '||w.title||' • version '||d.version);
    insert into mail(client,address,subject) select cid,email,'New files are ready' from accounts where client=cid;
    return to_jsonb(d);
  elsif op='withdrawDelivery' and staff then
    update deliveries set withdrawn=true where id=item and work in(select id from works where client=cid)
      returning * into strict d;
    insert into events(client,actor,label) values(cid,actor,'Withdrew delivery '||d.version);
    return '{}'::jsonb;
  end if;
  select x.* into strict f from files x join works y on y.id=x.work where x.id=item and y.client=cid for update of x;
  if op in ('start','cursor','advance','finish') then
    if f.incoming=staff or f.uploader<>uid_ or (op='start' and
       (f.label<>p->>'label' or f.bytes<>(p->>'bytes')::bigint or w.id<>f.work))
      then raise exception 'Upload mismatch'; end if;
    if f.state='uploading' then
      if op='cursor' then
        update files set cursor_id=p->>'cursor',received=0 where id=item and (cursor_id is null or cursor_id=p->>'old');
      elsif op='advance' then
        update files set received=(p->>'offset')::bigint where id=item and cursor_id=p->>'cursor'
          and received=(p->>'previous')::bigint and (p->>'offset')::bigint<=bytes;
      elsif op='finish' then
        update files set state='pending',revision=p->>'rev',provider_id=p->>'provider',cursor_id=null
          where id=item and received=bytes and cursor_id=p->>'cursor';
      end if;
    end if;
    return (select to_jsonb(x) from files x where id=item);
  elsif op='seen' and staff and f.incoming then
    update files set seen=true where id=item;
  elsif op='rescan' and staff and f.state in ('blocked','missing') then
    update files set state='pending',preview=null where id=item;
  elsif op in ('read','missing','ticket') and f.state='ready' then
    select * into d from deliveries where id=f.delivery and not withdrawn;
    if not staff and not f.incoming and (d.id is null or (not d.downloads and p->>'mode' is distinct from 'preview'))
      then raise exception 'No file access'; end if;
    if op='ticket' and staff then
      insert into tickets values(p->>'digest',actor,cid,f.id,now()+interval '2 minutes');
    elsif op='missing' then
      update files set state='missing' where id=item;
    elsif op='read' then
      if p->>'mode'='preview' and f.preview is null then raise exception 'Preview unavailable'; end if;
      if not staff and not f.incoming and p->>'mode'='original' then
        insert into events(client,label) values(cid,'Download requested • '||f.label);
      end if;
      return jsonb_build_object('label',f.label,'rev',case when p->>'mode'='preview' then f.preview else f.revision end);
    end if;
  else raise exception 'Operation not available for this file'; end if;
  return '{}'::jsonb;
end $$;

create function public.portal_api(p_op text,p_actor uuid,p_session text,p jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,client_portal as $$
declare
  cid uuid; team uuid; admin_ boolean; a accounts; c public.clients; staff boolean;
  email_ text:=lower(btrim(p->>'email')); engineers_ uuid[]; item uuid:=(p->>'id')::uuid;
  workspace_ uuid:=(p->>'workspace')::uuid; principal_ uuid:=(p->>'principal')::uuid;
begin
  if p_op in ('mailJob','mailed','scanJob','scanned') then return jobs(p_op,p); end if;
  if p_op in ('eligible','login') then
    select * into a from accounts where email=email_ and not revoked and
      (principal is not null or expires>now()) for update;
    if not found then return null; end if;
    if p_op='eligible' then
      insert into challenges(digest,client) values(p_session,a.client);
      return 'true'::jsonb;
    end if;
    delete from challenges where digest=p->>'challenge' and client=a.client and expires>now() and issued>=a.invited_at;
    if not found then raise exception 'Please request a new code.'; end if;
    if principal_ is null or (a.principal is not null and a.principal<>principal_)
      then raise exception 'Please request a new code.'; end if;
    update accounts set principal=principal_ where client=a.client;
    insert into logins values(p_session,a.client,now()+interval '14 days');
    insert into events(client,label) values(a.client,'Signed in');
    return 'true'::jsonb;
  elsif p_op='logout' then
    delete from logins where digest=p_session;
    return '{}'::jsonb;
  elsif p_op in ('redeem','missingTicket') then
    select actor,client into strict p_actor,cid from tickets where digest=p_session and file=item and expires>now();
    p_op:=case when p_op='redeem' then 'read' else 'missing' end;
  end if;
  staff:=p_actor is not null;
  if staff then
    select team_id,role::text in ('admin','owner') into strict team,admin_ from public.team_members
      where id=p_actor and status='active';
    if p_op='directory' then
      return jsonb_build_object('admin',admin_,
        'engineers',(select jsonb_agg(jsonb_build_object('id',id,'name',display_name) order by display_name)
          from public.team_members where team_id=team and status='active'),
        'people',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,
          'requests',(select count(*) from requests where client=x.id and status='requested'),
          'incoming',(select count(*) from files f join works w on w.id=f.work where w.client=x.id and f.incoming and f.state='ready' and not f.seen),
          'alerts',(select count(*) from files f join works w on w.id=f.work where w.client=x.id and f.state in ('blocked','missing'))+
            (select count(*) from mail where client=x.id and sent is null and attempts>=5)
        ) order by x.name) from public.clients x left join accounts ac on ac.client=x.id
         where x.team_id=team and not x.archived and (admin_ or p_actor=any(ac.engineers))),'[]'));
    end if;
    cid:=coalesce(cid,(p->>'client')::uuid);
  else
    select client into strict cid from logins where digest=p_session and expires>now();
  end if;
  select * into strict c from public.clients where id=cid and not archived for update;
  if staff and team is distinct from c.team_id then raise exception 'Wrong team'; end if;
  if admin_ then insert into accounts(client) values(cid) on conflict do nothing; end if;
  select * into strict a from accounts where client=cid for update;
  if staff and not (coalesce(admin_,false) or p_actor=any(a.engineers)) then raise exception 'Not assigned'; end if;
  if not staff and (a.revoked or a.principal is null or a.email is distinct from lower(btrim(c.email))
    or not exists(select from logins where digest=p_session and client=cid and expires>now()))
    then raise exception 'Sign in again'; end if;
  if p_op='overview' then return overview(cid,staff) || jsonb_build_object('viewerId',p_actor);
  elsif p_op='assign' and admin_ then
    engineers_:=array(select distinct jsonb_array_elements_text(p->'engineers')::uuid);
    if cardinality(engineers_)<>(select count(*) from public.team_members where id=any(engineers_) and team_id=team and status='active')
      then raise exception 'Invalid engineer'; end if;
    update accounts set engineers=engineers_ where client=cid;
    insert into events(client,actor,label) values(cid,p_actor,'Changed assigned engineers');
  elsif p_op in ('invite','revoke') and admin_ then
    delete from logins where client=cid;
    delete from mail where client=cid and sent is null;
    if p_op='invite' then
      email_:=lower(btrim(c.email));
      if email_ is null or email_ not like '%_@_%._%' or email_ is distinct from lower(btrim(p->>'email'))
        then raise exception 'Confirm the contact email in Clients.'; end if;
      if cardinality(a.engineers)=0 then raise exception 'Assign an engineer first.'; end if;
      update accounts set email=email_,revoked=false,principal=null,invited_at=now(),expires=now()+interval '7 days' where client=cid;
      insert into mail(client,address,subject) values(cid,email_,'Your Checkmark Audio invitation');
    else
      update accounts set revoked=true,email=null,principal=null where client=cid;
    end if;
    insert into events(client,actor,label) values(cid,p_actor,case when p_op='invite' then 'Invitation queued' else 'Access revoked' end);
  elsif p_op='retryMail' and staff then
    update mail set attempts=0,retry_at=now() where client=cid and sent is null and attempts>=5;
  elsif p_op='credit' and staff then
    -- The account is locked above, so two charges cannot spend the same minutes.
    if (p->>'minutes')::integer>0 and not coalesce(admin_,false) then raise exception 'Only admins can issue prepaid time.'; end if;
    if exists(select from credits where id=item) then
      if not exists(select from credits l where l.id=item and l.client=cid and l.actor=p_actor
        and l.minutes=(p->>'minutes')::integer and l.reason=btrim(p->>'reason')
        and l.paid_cents is not distinct from (p->>'paidCents')::integer)
        then raise exception 'The entry has already been used.'; end if;
    else
      if (select coalesce(sum(minutes),0) from credits where client=cid)+(p->>'minutes')::integer<0
        then raise exception 'Not enough prepaid time.'; end if;
      insert into credits(id,client,actor,minutes,paid_cents,reason)
        values(item,cid,p_actor,(p->>'minutes')::integer,(p->>'paidCents')::integer,btrim(p->>'reason'));
      insert into events(client,actor,label) values(cid,p_actor,'Prepaid minutes • '||(p->>'minutes'));
    end if;
    return jsonb_build_object('id',item);
  elsif p_op='note' and staff then
    insert into notes(client,author,body) values(cid,p_actor,btrim(p->>'body'));
  elsif p_op='work' then
    if workspace_ is not null and (not staff or not exists(select from public.projects where team_id=team and id=workspace_))
      then raise exception 'Invalid project'; end if;
    insert into works(id,client,title,workspace,client_created) values(item,cid,btrim(p->>'title'),workspace_,not staff);
    return jsonb_build_object('id',item);
  elsif p_op='link' and staff and exists(select from public.projects where team_id=team and id=workspace_) then
    update works set workspace=workspace_ where id=item and client=cid;
  elsif p_op in ('slots','request','decide','propose','accept','withdraw') then
    return booking_action(p_op,cid,c.team_id,p_actor,p);
  else return file_action(p_op,cid,p_actor,p);
  end if;
  return '{}'::jsonb;
end $$;

revoke all on function public.portal_api(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.portal_api(text,uuid,text,jsonb) to service_role;
revoke all on all functions in schema client_portal from public,anon,authenticated;
commit;
