-- Gable · Comunicación jefe de obra ↔ cliente: fases/hitos con avance, chat de obra,
-- hilos (incidencias y decisiones de acabados) con discusión, documentos con versiones
-- y almacenamiento de fotos y planos.

create type public.issue_priority as enum ('baja', 'media', 'alta', 'urgente');
create type public.issue_status as enum ('abierta', 'en_curso', 'resuelta', 'cerrada');
create type public.issue_kind as enum ('incidencia', 'decision');
create type public.document_category as enum ('plano', 'plan_obra', 'licencia', 'contrato', 'memoria', 'otro');
create type public.chat_kind as enum ('texto', 'foto', 'enlace', 'hito', 'incidencia', 'sistema');
create type public.chat_channel as enum ('app', 'whatsapp');

-- ---------------------------------------------------------------------------
-- Hitos: ventana de fechas y % de avance. Mientras no existan presupuesto y
-- avance por partida (fases b y c), el avance global se pondera por `weight`.
-- ---------------------------------------------------------------------------
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  start_date date not null,
  end_date date not null,
  progress_pct numeric(5,2) not null default 0 check (progress_pct between 0 and 100),
  weight numeric(14,2) not null default 1 check (weight > 0),
  sort integer not null default 0,
  client_visible boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (end_date >= start_date)
);
create index on public.milestones (project_id, sort);

-- ---------------------------------------------------------------------------
-- Hilos: incidencias y decisiones (azulejos, colores…). Internos por defecto;
-- el equipo puede compartirlos con el cliente. En decisiones, `resuelta` = acordada.
-- ---------------------------------------------------------------------------
create table public.issues (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  number integer not null,
  kind public.issue_kind not null default 'incidencia',
  title text not null check (length(trim(title)) > 0),
  description text,
  priority public.issue_priority not null default 'media',
  status public.issue_status not null default 'abierta',
  assignee_id uuid references public.profiles (id),
  due_date date,
  milestone_id uuid references public.milestones (id) on delete set null,
  zone_id uuid references public.zones (id) on delete set null,
  photo_path text,
  client_visible boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  deleted_at timestamptz,
  unique (project_id, number)
);
create index on public.issues (project_id, status);

create table public.issue_comments (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  body text,
  photo_path text,
  created_at timestamptz not null default now(),
  check (coalesce(length(trim(body)), 0) > 0 or photo_path is not null)
);
create index on public.issue_comments (issue_id, created_at);

-- ---------------------------------------------------------------------------
-- Chat de la obra: una conversación por obra entre el equipo y el cliente.
-- Todo lo que se escribe aquí lo ve el cliente; lo interno va en incidencias.
-- ---------------------------------------------------------------------------
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid references public.profiles (id),
  kind public.chat_kind not null default 'texto',
  body text,
  photo_path text,
  link_url text check (link_url is null or link_url ~* '^https?://'),
  milestone_id uuid references public.milestones (id) on delete set null,
  issue_id uuid references public.issues (id) on delete set null,
  channel public.chat_channel not null default 'app',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.chat_messages (project_id, created_at);

-- ---------------------------------------------------------------------------
-- Documentos (planos, plan de obra, licencia, contrato…) con versiones
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  category public.document_category not null default 'plano',
  title text not null check (length(trim(title)) > 0),
  client_visible boolean not null default false,
  current_version_id uuid,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.documents (project_id, category);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  version_no integer not null,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  notes text,
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (document_id, version_no)
);
alter table public.documents add constraint documents_current_version_fk
  foreign key (current_version_id) references public.document_versions (id) on delete set null;

-- Cada versión nueva pasa a ser la actual.
create or replace function public.set_current_document_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.documents set current_version_id = new.id, updated_at = now() where id = new.document_id;
  return new;
end $$;
create trigger trg_document_versions_current after insert on public.document_versions
  for each row execute function public.set_current_document_version();
revoke execute on function public.set_current_document_version() from authenticated, anon, public;

create or replace function public.can_see_document(p_document uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.documents d
    where d.id = p_document and d.deleted_at is null
      and (public.is_project_staff(d.project_id)
           or (d.client_visible and public.is_project_client(d.project_id)))
  )
$$;

create trigger trg_documents_updated before update on public.documents for each row execute function public.set_updated_at();
create trigger trg_documents_activity after insert or update or delete on public.documents
  for each row execute function public.log_activity();

create trigger trg_milestones_updated before update on public.milestones for each row execute function public.set_updated_at();
create trigger trg_issues_updated before update on public.issues for each row execute function public.set_updated_at();

create trigger trg_milestones_activity after insert or update or delete on public.milestones
  for each row execute function public.log_activity();
create trigger trg_issues_activity after insert or update or delete on public.issues
  for each row execute function public.log_activity();
revoke execute on function public.log_activity() from authenticated, anon, public;

-- Número correlativo de incidencia por obra (#1, #2…)
create or replace function public.set_issue_number() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.number is null then
    perform pg_advisory_xact_lock(hashtext(new.project_id::text));
    select coalesce(max(number), 0) + 1 into new.number from public.issues where project_id = new.project_id;
  end if;
  if new.status in ('resuelta', 'cerrada') and (tg_op = 'INSERT' or old.status not in ('resuelta', 'cerrada')) then
    new.resolved_at := now();
  elsif new.status in ('abierta', 'en_curso') then
    new.resolved_at := null;
  end if;
  return new;
end $$;
create trigger trg_issues_number before insert or update on public.issues
  for each row execute function public.set_issue_number();
revoke execute on function public.set_issue_number() from authenticated, anon, public;

-- ¿Puede el usuario actual ver esta incidencia? (equipo, o cliente si está compartida)
create or replace function public.can_see_issue(p_issue uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.issues i
    where i.id = p_issue and i.deleted_at is null
      and (public.is_project_staff(i.project_id)
           or (i.client_visible and public.is_project_client(i.project_id)))
  )
$$;

-- Avance global de la obra (0–100), ponderado por el peso de cada hito. Cuenta todos los hitos
-- (también los internos) para que equipo y cliente vean la misma cifra.
create or replace function public.project_progress(p_project uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case
    when not (public.is_project_member(p_project) or public.is_project_staff(p_project)) then null
    else round(coalesce(sum(m.progress_pct * m.weight) / nullif(sum(m.weight), 0), 0), 1)
  end
  from public.milestones m
  where m.project_id = p_project and m.deleted_at is null
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.milestones, public.issues, public.issue_comments, public.chat_messages, public.documents, public.document_versions to authenticated, service_role;
revoke all on public.milestones, public.issues, public.issue_comments, public.chat_messages, public.documents, public.document_versions from anon;
grant execute on function public.can_see_issue(uuid), public.can_see_document(uuid), public.project_progress(uuid) to authenticated;
revoke execute on function public.can_see_issue(uuid), public.can_see_document(uuid), public.project_progress(uuid) from anon, public;

alter table public.milestones enable row level security;
alter table public.issues enable row level security;
alter table public.issue_comments enable row level security;
alter table public.chat_messages enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;

-- milestones: el equipo ve todos; el cliente, los visibles. Editan director y jefe de obra.
create policy milestones_select on public.milestones for select to authenticated
  using (public.is_project_staff(project_id)
         or (client_visible and deleted_at is null and public.is_project_client(project_id)));
create policy milestones_write on public.milestones for all to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

-- issues: internas salvo que se compartan. Las crea y edita el equipo (no el cliente).
create policy issues_select on public.issues for select to authenticated
  using (public.is_project_staff(project_id)
         or (client_visible and deleted_at is null and public.is_project_client(project_id)));
create policy issues_insert on public.issues for insert to authenticated
  with check (public.is_project_staff(project_id) and created_by = auth.uid());
create policy issues_update on public.issues for update to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

-- issue_comments: quien ve la incidencia puede leer y comentar en ella.
create policy issue_comments_select on public.issue_comments for select to authenticated
  using (public.can_see_issue(issue_id));
create policy issue_comments_insert on public.issue_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_see_issue(issue_id)
              and project_id = (select i.project_id from public.issues i where i.id = issue_id));
create policy issue_comments_delete_own on public.issue_comments for delete to authenticated
  using (author_id = auth.uid());

-- chat_messages: cualquiera de la obra lee y escribe como sí mismo.
-- Una tarjeta de incidencia solo se puede enviar si la incidencia está compartida.
create policy chat_select on public.chat_messages for select to authenticated
  using (public.is_project_member(project_id) or public.is_project_staff(project_id));
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_project_member(project_id)
    and kind <> 'sistema'
    and (issue_id is null or exists (
      select 1 from public.issues i where i.id = issue_id and i.project_id = chat_messages.project_id and i.client_visible))
    and (milestone_id is null or exists (
      select 1 from public.milestones m where m.id = milestone_id and m.project_id = chat_messages.project_id and m.client_visible))
  );
create policy chat_update_own on public.chat_messages for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

-- documents: el equipo los ve todos; el cliente, los marcados como visibles (versión actual).
create policy documents_select on public.documents for select to authenticated
  using (public.can_see_document(id));
create policy documents_write on public.documents for all to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));
create policy document_versions_select on public.document_versions for select to authenticated
  using (public.is_project_staff(project_id)
         or (public.can_see_document(document_id)
             and id = (select d.current_version_id from public.documents d where d.id = document_id)));
create policy document_versions_insert on public.document_versions for insert to authenticated
  with check (public.can_edit_project(project_id) and uploaded_by = auth.uid()
              and project_id = (select d.project_id from public.documents d where d.id = document_id));

-- ---------------------------------------------------------------------------
-- Storage: bucket privado `project-media`, rutas `{project_id}/chat/...`,
-- `{project_id}/issues/{issue_id}/...` y `{project_id}/docs/{document_id}/...`. Cada fichero hereda la visibilidad de su fila.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('project-media', 'project-media', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do nothing;

    execute $p$
      create policy project_media_read on storage.objects for select to authenticated
      using (
        bucket_id = 'project-media' and (
          ((storage.foldername(name))[2] = 'chat'
             and (public.is_project_member(((storage.foldername(name))[1])::uuid)
                  or public.is_project_staff(((storage.foldername(name))[1])::uuid)))
          or ((storage.foldername(name))[2] = 'issues'
             and public.can_see_issue(((storage.foldername(name))[3])::uuid))
          or ((storage.foldername(name))[2] = 'docs'
             and public.can_see_document(((storage.foldername(name))[3])::uuid))
        )
      )$p$;
    execute $p$
      create policy project_media_upload on storage.objects for insert to authenticated
      with check (
        bucket_id = 'project-media' and (
          ((storage.foldername(name))[2] = 'chat'
             and public.is_project_member(((storage.foldername(name))[1])::uuid))
          or ((storage.foldername(name))[2] = 'issues'
             and public.can_see_issue(((storage.foldername(name))[3])::uuid))
          or ((storage.foldername(name))[2] = 'docs'
             and public.can_edit_project(((storage.foldername(name))[1])::uuid))
        )
      )$p$;
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.chat_messages, public.issue_comments;
  end if;
end $$;
