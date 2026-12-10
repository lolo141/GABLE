-- Gable · Conversación en cada plano o documento.
-- Los planos los sube el jefe de obra (o la dirección). Cada plano tiene su chat de comentarios,
-- con fotos, adjuntos y enlaces, para el equipo y, si el plano está compartido, el propietario.

create table public.document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  version_no integer,                       -- versión del plano a la que se refiere (opcional)
  author_id uuid not null references public.profiles (id) default auth.uid(),
  body text check (body is null or length(body) <= 4000),
  photo_path text,
  file_path text,
  file_name text,
  file_mime text,
  file_size bigint,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (body is not null or photo_path is not null or file_path is not null),
  check (photo_path is null or photo_path like project_id::text || '/doccomments/' || document_id::text || '/%'),
  check (file_path is null or file_path like project_id::text || '/doccomments/' || document_id::text || '/%')
);
create index on public.document_comments (document_id, created_at);

-- La obra se toma del documento y el autor es quien escribe.
create or replace function public.document_comment_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select d.project_id into new.project_id from public.documents d where d.id = new.document_id;
  if tg_op = 'INSERT' then new.author_id := coalesce(auth.uid(), new.author_id); end if;
  return new;
end $$;
create trigger trg_document_comments_before before insert on public.document_comments
  for each row execute function public.document_comment_before();
revoke execute on function public.document_comment_before() from authenticated, anon, public;

grant select, insert, update on public.document_comments to authenticated, service_role;
revoke all on public.document_comments from anon;
alter table public.document_comments enable row level security;

create policy document_comments_select on public.document_comments for select to authenticated
  using (deleted_at is null and public.can_see_document(document_id));
create policy document_comments_insert on public.document_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_see_document(document_id));
-- Cada uno puede borrar (ocultar) lo suyo.
create policy document_comments_update on public.document_comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

-- Resumen para la lista de planos: nº de comentarios y el último.
create or replace function public.document_comment_counts(p_project uuid)
returns table (document_id uuid, comments integer, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.document_id, count(*)::int, max(c.created_at)
  from public.document_comments c
  where c.project_id = p_project and c.deleted_at is null and public.can_see_document(c.document_id)
  group by c.document_id
$$;
revoke execute on function public.document_comment_counts(uuid) from anon, public;
grant execute on function public.document_comment_counts(uuid) to authenticated;

-- Adjuntos de los comentarios: `{project_id}/doccomments/{document_id}/...`.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists project_doccomments_read on storage.objects';
    execute 'drop policy if exists project_doccomments_upload on storage.objects';
    execute $p$
      create policy project_doccomments_read on storage.objects for select to authenticated
      using (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'doccomments'
             and public.can_see_document(((storage.foldername(name))[3])::uuid))$p$;
    execute $p$
      create policy project_doccomments_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'doccomments'
                  and public.can_see_document(((storage.foldername(name))[3])::uuid))$p$;
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.document_comments;
  end if;
end $$;
