-- Private links are metadata on the owner's row only. No shared task or activity.
alter table public.private_tasks
  add column project_id uuid references public.projects(id) on delete set null,
  add column project_objective_id uuid references public.project_objectives(id) on delete set null;
revoke insert, update on public.private_tasks from authenticated;
grant insert(title, owner_id), update(title, due_date, is_required, is_completed) on public.private_tasks to authenticated;

create function public.link_my_task(p_task uuid, p_private boolean, p_project uuid, p_objective uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare actor uuid := auth.uid(); team uuid := public.get_my_team_id();
begin
  if not exists(select from public.team_members where id=actor and team_id=team and status='active') then
    raise exception 'Active membership required';
  end if;
  if p_project is not null then
    perform public.assert_project_member(p_project);
    perform from public.projects where id=p_project and team_id=team and status in ('active','planned') for update;
    if not found then raise exception 'Choose an open project'; end if;
  elsif not p_private then
    raise exception 'Choose a project';
  end if;
  if p_objective is not null then
    perform from public.project_objectives where id=p_objective and project_id=p_project and not is_completed for update;
    if not found then raise exception 'Choose an open objective in this project'; end if;
  end if;
  if p_private then
    update public.private_tasks set project_id=p_project, project_objective_id=p_objective
      where id=p_task and owner_id=actor;
  else
    update public.assigned_tasks t set project_id=p_project, project_objective_id=p_objective, updated_at=now()
      where t.id=p_task and t.assigned_to=actor and t.team_id=team and t.scope='member'
        and t.project_id is null and not t.is_completed
        and exists(select from public.assignment_recipients r where r.id=t.recipient_assignment_id and r.status='active');
  end if;
  if not found then raise exception 'This task is unavailable or already linked'; end if;
end $$;
revoke all on function public.link_my_task(uuid,boolean,uuid,uuid) from public,anon;
grant execute on function public.link_my_task(uuid,boolean,uuid,uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.get_member_assigned_tasks(p_user_id uuid, p_include_completed boolean DEFAULT false, p_only_overview boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_caller_id uuid := auth.uid();
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_caller_id <> p_user_id AND NOT public.is_team_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id',                      t.id,
        'title',                   t.title,
        'description',             t.description,
        'category',                t.category,
        'sort_order',              t.sort_order,
        'is_required',             t.is_required,
        'is_completed',            t.is_completed,
        'completed_at',            t.completed_at,
        'due_date',                t.due_date,
        'visible_on_overview',     t.visible_on_overview,
        'source_type',             t.source_type,
        'source_template_id',      t.source_template_id,
        'source_template_item_id', t.source_template_item_id,
        'created_at',              t.created_at,
        'updated_at',              t.updated_at,
        'scope',                   t.scope,
        'assigned_to',             t.assigned_to,
        'assigned_to_name',        assignee.display_name,
        'project_id', t.project_id,
        'project_objective_id', t.project_objective_id,
        'completed_by_name',       finisher.display_name,
        'can_complete', (
          (t.project_id IS NULL OR public.is_project_member(t.project_id, v_caller_id))
          AND (NOT t.is_completed OR t.completed_by = v_caller_id
            OR t.assigned_to = v_caller_id OR public.is_team_admin())
        ),
        'batch', jsonb_build_object(
          'id',              b.id,
          'assignment_type', b.assignment_type,
          'title',           b.title,
          'description',     b.description,
          'assigned_by',     b.assigned_by,
          'created_at',      b.created_at
        )
      ) ORDER BY b.created_at DESC, t.sort_order ASC, t.created_at ASC
    )
    FROM assigned_tasks t
    JOIN assignment_recipients ar ON ar.id = t.recipient_assignment_id
    JOIN task_assignment_batches b ON b.id = ar.batch_id
    LEFT JOIN public.team_members finisher ON finisher.id = t.completed_by AND finisher.team_id = t.team_id
    LEFT JOIN intern_users assignee ON assignee.id = t.assigned_to
    WHERE t.assigned_to = p_user_id
      AND ar.status = 'active'
      AND (p_include_completed OR t.is_completed = false)
      AND (NOT p_only_overview OR t.visible_on_overview = true)
  ), '[]'::jsonb);
END;
$function$;
