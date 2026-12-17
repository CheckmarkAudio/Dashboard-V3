-- Personal notes never enter assignment, reporting or notification tables.
create table public.private_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  is_required boolean not null default false,
  due_date date,
  is_completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index private_tasks_owner on public.private_tasks(owner_id,created_at desc);
alter table public.private_tasks enable row level security;
revoke all on public.private_tasks from public, anon, authenticated;
grant select, insert, update, delete on public.private_tasks to authenticated;
create policy own_private_tasks on public.private_tasks for all to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.complete_assigned_task(p_assigned_task_id uuid, p_is_completed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_task assigned_tasks%ROWTYPE;
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT t.* INTO v_task FROM public.assigned_tasks t
    JOIN public.team_members m ON m.id = v_caller AND m.team_id = t.team_id AND m.status = 'active'
    WHERE t.id = p_assigned_task_id AND t.team_id = public.get_my_team_id()
      AND (t.recipient_assignment_id IS NULL OR EXISTS (
        SELECT 1 FROM public.assignment_recipients ar
        WHERE ar.id = t.recipient_assignment_id AND ar.status = 'active'))
    FOR UPDATE OF t;
  IF NOT FOUND OR p_is_completed IS NULL THEN
    RAISE EXCEPTION 'Task unavailable' USING ERRCODE = '42501';
  END IF;
  IF v_task.project_id IS NOT NULL THEN
    PERFORM public.assert_project_member(v_task.project_id);
  END IF;
  -- A second click from a stale list must not take someone else's credit.
  IF v_task.is_completed = p_is_completed THEN
    RAISE EXCEPTION 'Task already changed. List refreshed.';
  END IF;
  IF NOT p_is_completed AND v_task.completed_by IS DISTINCT FROM v_caller
    AND v_task.assigned_to IS DISTINCT FROM v_caller AND NOT public.is_team_admin() THEN
    RAISE EXCEPTION 'Only the finisher, assignee or admin can reopen this task' USING ERRCODE = '42501';
  END IF;

  UPDATE assigned_tasks
  SET is_completed  = p_is_completed,
      completed_at  = CASE WHEN p_is_completed THEN now() ELSE NULL END,
      completed_by  = CASE WHEN p_is_completed THEN v_caller ELSE NULL END,
      updated_at    = now()
  WHERE id = p_assigned_task_id
  RETURNING * INTO v_task;

  RETURN to_jsonb(v_task);
END;
$function$;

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

CREATE OR REPLACE FUNCTION public.get_studio_assigned_tasks(p_user_id uuid, p_include_completed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id uuid := auth.uid();
  v_team_id   uuid := public.get_my_team_id();
BEGIN
  IF v_caller_id IS NULL THEN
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
        'studio_space',            t.studio_space,
        'recurrence_spec',         t.recurrence_spec,
        'assigned_to',             t.assigned_to,
        'assigned_to_name',        assignee.display_name,
        'completed_by_name',       finisher.display_name,
        'can_complete', (
          (t.project_id IS NULL OR public.is_project_member(t.project_id, v_caller_id))
          AND (NOT t.is_completed OR t.completed_by = v_caller_id
            OR t.assigned_to = v_caller_id OR public.is_team_admin())
        ),
        'batch', NULL
      )
      ORDER BY t.is_completed ASC,
               t.studio_space NULLS FIRST,
               t.due_date NULLS LAST,
               t.sort_order ASC,
               t.created_at DESC
    )
    FROM public.assigned_tasks t
    LEFT JOIN public.team_members finisher ON finisher.id = t.completed_by AND finisher.team_id = t.team_id
    LEFT JOIN intern_users assignee ON assignee.id = t.assigned_to
    WHERE t.team_id = v_team_id
      AND t.scope = 'studio'
      AND (p_include_completed OR t.is_completed = false)
  ), '[]'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_team_assigned_tasks(p_user_id uuid, p_include_completed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id uuid := auth.uid();
  v_team_id   uuid := public.get_my_team_id();
BEGIN
  IF v_caller_id IS NULL THEN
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
        'completed_by_name',       finisher.display_name,
        'can_complete', (
          (t.project_id IS NULL OR public.is_project_member(t.project_id, v_caller_id))
          AND (NOT t.is_completed OR t.completed_by = v_caller_id
            OR t.assigned_to = v_caller_id OR public.is_team_admin())
        ),
        'batch', CASE
          WHEN b.id IS NULL THEN NULL
          ELSE jsonb_build_object(
            'id',              b.id,
            'assignment_type', b.assignment_type,
            'title',           b.title,
            'description',     b.description,
            'assigned_by',     b.assigned_by,
            'created_at',      b.created_at
          )
        END
      )
      ORDER BY t.is_completed ASC,
               t.due_date NULLS LAST,
               t.sort_order ASC,
               t.created_at DESC
    )
    FROM public.assigned_tasks t
    LEFT JOIN public.assignment_recipients ar ON ar.id = t.recipient_assignment_id
    LEFT JOIN public.task_assignment_batches b ON b.id = ar.batch_id
    LEFT JOIN public.team_members finisher ON finisher.id = t.completed_by AND finisher.team_id = t.team_id
    LEFT JOIN public.team_members assignee ON assignee.id = t.assigned_to
    WHERE t.team_id = v_team_id
      AND (ar.id IS NULL OR ar.status = 'active')
      AND (p_include_completed OR t.is_completed = false)
  ), '[]'::jsonb);
END;
$function$;
