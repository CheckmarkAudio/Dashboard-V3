begin;
create table public.project_task_images (
  task_id uuid primary key references public.assigned_tasks(id) on delete cascade,
  image text not null check (length(image) between 32 and 2800000 and left(image,23) = 'data:image/jpeg;base64,')
);
alter table public.project_task_images enable row level security;
revoke all on public.project_task_images from public, anon, authenticated;
grant select, insert on public.project_task_images to authenticated;
create policy task_image_read on public.project_task_images for select to authenticated using (
  exists (select 1 from public.assigned_tasks t where t.id = task_id and t.team_id = public.get_my_team_id() and t.project_id is not null)
);
create policy task_image_create on public.project_task_images for insert to authenticated with check (
  exists (select 1 from public.assigned_tasks t where t.id = task_id and t.team_id = public.get_my_team_id() and t.assigned_to = auth.uid() and t.project_id is not null)
);
create function public.add_project_task_with_image(p_project_id uuid, p_title text, p_image text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare created_id uuid;
begin
  select id into created_id from public.add_project_task(p_project_id, p_title, null);
  insert into public.project_task_images(task_id,image) values (created_id,p_image);
  return created_id;
end;
$$;
revoke all on function public.add_project_task_with_image(uuid,text,text) from public, anon;
grant execute on function public.add_project_task_with_image(uuid,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
