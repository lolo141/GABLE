-- Gable · Resumen semanal e historias.
-- El jefe de obra (o la dirección) escribe cada domingo o lunes un resumen de lo que va a pasar
-- en la semana y, durante la semana, sube historias (foto + texto corto) que el propietario
-- ve como en Instagram. Al publicar el resumen se avisa en el chat.

create table public.weekly_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  summary text not null check (length(trim(summary)) > 0),
  created_by uuid references public.profiles (id) default auth.uid(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, week_start)
);

create table public.weekly_stories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  photo_path text,
  caption text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (photo_path is not null or length(trim(coalesce(caption, ''))) > 0),
  check (photo_path is null or photo_path like project_id::text || '/weekly/%')
);
create index on public.weekly_stories (project_id, week_start, created_at);

create trigger trg_weekly_updates_updated before update on public.weekly_updates for each row execute function public.set_updated_at();

-- Autor fijado por la base de datos y aviso en el chat la primera vez que se publica.
create or replace function public.weekly_update_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.uid(), new.created_by); end if;
  if tg_op = 'UPDATE' then new.project_id := old.project_id; new.week_start := old.week_start; end if;
  return new;
end $$;
create trigger trg_weekly_updates_before before insert or update on public.weekly_updates
  for each row execute function public.weekly_update_before();

create or replace function public.weekly_update_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_who text;
begin
  if new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null) then
    select split_part(p.full_name, ' ', 1) into v_who from public.profiles p where p.id = new.created_by;
    insert into public.chat_messages (project_id, author_id, kind, body)
    values (new.project_id, null, 'sistema',
            format('%s ha publicado el resumen de la semana del %s', coalesce(nullif(v_who, ''), 'El equipo'), to_char(new.week_start, 'DD/MM')));
  end if;
  return null;
end $$;
create trigger trg_weekly_updates_notice after insert or update of published_at on public.weekly_updates
  for each row execute function public.weekly_update_notice();

create or replace function public.weekly_story_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.uid(), new.created_by); end if;
  if tg_op = 'UPDATE' then new.project_id := old.project_id; new.created_by := old.created_by; end if;
  return new;
end $$;
create trigger trg_weekly_stories_before before insert or update on public.weekly_stories
  for each row execute function public.weekly_story_before();
revoke execute on function public.weekly_update_before(), public.weekly_update_notice(), public.weekly_story_before() from authenticated, anon, public;

grant select, insert, update, delete on public.weekly_updates, public.weekly_stories to authenticated, service_role;
revoke all on public.weekly_updates, public.weekly_stories from anon;
alter table public.weekly_updates enable row level security;
alter table public.weekly_stories enable row level security;

-- El equipo ve borradores; el propietario solo lo publicado.
create policy weekly_updates_select on public.weekly_updates for select to authenticated
  using (public.is_project_staff(project_id) or (published_at is not null and public.is_project_client(project_id)));
create policy weekly_updates_write on public.weekly_updates for all to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

create policy weekly_stories_select on public.weekly_stories for select to authenticated
  using (deleted_at is null and (public.is_project_staff(project_id) or public.is_project_client(project_id)));
create policy weekly_stories_write on public.weekly_stories for all to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

-- Fotos de las historias: `{project_id}/weekly/{archivo}`.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists project_weekly_read on storage.objects';
    execute 'drop policy if exists project_weekly_upload on storage.objects';
    execute $p$
      create policy project_weekly_read on storage.objects for select to authenticated
      using (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'weekly'
             and (public.is_project_staff(((storage.foldername(name))[1])::uuid)
                  or public.is_project_client(((storage.foldername(name))[1])::uuid)))$p$;
    execute $p$
      create policy project_weekly_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'weekly'
                  and public.can_edit_project(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.weekly_updates, public.weekly_stories;
  end if;
end $$;
