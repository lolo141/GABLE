-- Gable · Hitos dentro de cada fase. El jefe de obra los va marcando y el avance de la fase
-- (y con él el de la obra) se recalcula solo. Cada hito terminado avisa en el chat.

create table public.milestone_tasks (
  id uuid primary key default gen_random_uuid(),
  milestone_id uuid not null references public.milestones (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sort integer not null default 0,
  weight numeric(10,2) not null default 1 check (weight > 0),
  done_at timestamptz,
  done_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.milestone_tasks (milestone_id, sort);

create trigger trg_milestone_tasks_updated before update on public.milestone_tasks for each row execute function public.set_updated_at();

-- Coherencia: el hito pertenece a la obra de su fase; quién y cuándo lo marca lo pone la base de datos.
create or replace function public.milestone_task_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select m.project_id into new.project_id from public.milestones m where m.id = new.milestone_id;
  if new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null) then
    new.done_by := coalesce(auth.uid(), new.done_by);
  elsif new.done_at is null then
    new.done_by := null;
  end if;
  return new;
end $$;
create trigger trg_milestone_tasks_before before insert or update on public.milestone_tasks
  for each row execute function public.milestone_task_before();

-- Recalcula el % de la fase con sus hitos y avisa en el chat cuando se completa uno.
create or replace function public.milestone_task_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ms uuid := coalesce(new.milestone_id, old.milestone_id);
  v_pct numeric;
  v_m public.milestones;
  v_who text;
begin
  select round(coalesce(sum(weight) filter (where done_at is not null) * 100 / nullif(sum(weight), 0), 0), 2)
    into v_pct from public.milestone_tasks where milestone_id = v_ms;
  update public.milestones set progress_pct = coalesce(v_pct, 0) where id = v_ms
    returning * into v_m;

  if tg_op <> 'DELETE' and new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null) and v_m.client_visible then
    select split_part(p.full_name, ' ', 1) into v_who from public.profiles p where p.id = new.done_by;
    insert into public.chat_messages (project_id, author_id, kind, body, milestone_id)
    values (new.project_id, null, 'sistema',
            format('%s ha completado «%s» · %s al %s %%', coalesce(nullif(v_who, ''), 'El equipo'), new.name, v_m.name, trim(to_char(v_m.progress_pct, 'FM990'))),
            v_ms);
  end if;
  return null;
end $$;
create trigger trg_milestone_tasks_after after insert or update of done_at, weight, milestone_id or delete on public.milestone_tasks
  for each row execute function public.milestone_task_after();
revoke execute on function public.milestone_task_before(), public.milestone_task_after() from authenticated, anon, public;

create trigger trg_milestone_tasks_activity after insert or update or delete on public.milestone_tasks
  for each row execute function public.log_activity();

grant select, insert, update, delete on public.milestone_tasks to authenticated, service_role;
revoke all on public.milestone_tasks from anon;
alter table public.milestone_tasks enable row level security;

create policy milestone_tasks_select on public.milestone_tasks for select to authenticated
  using (public.is_project_staff(project_id)
         or exists (select 1 from public.milestones m where m.id = milestone_id and m.client_visible and m.deleted_at is null
                    and public.is_project_client(m.project_id)));
-- Marcan y editan hitos la dirección y el jefe de obra.
create policy milestone_tasks_write on public.milestone_tasks for all to authenticated
  using (public.can_edit_project(project_id))
  with check (public.can_edit_project((select m.project_id from public.milestones m where m.id = milestone_id)));

-- Avance en directo para el propietario.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.milestone_tasks;
  end if;
end $$;
