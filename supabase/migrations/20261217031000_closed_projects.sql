create function public.set_project_closed(p_project uuid, p_closed boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.projects p
    set status = case when p_closed then 'paused' else 'active' end, updated_at = now()
    where p.id=p_project and p.team_id=public.get_my_team_id()
      and p.status = case when p_closed then 'active' else 'paused' end
      and (p.owner_id=auth.uid() or public.is_team_admin())
      and exists(select from public.team_members m where m.id=auth.uid() and m.team_id=p.team_id and m.status='active');
  if not found then raise exception 'Project status changed or you do not have permission'; end if;
end $$;
revoke all on function public.set_project_closed(uuid,boolean) from public,anon;
grant execute on function public.set_project_closed(uuid,boolean) to authenticated;
