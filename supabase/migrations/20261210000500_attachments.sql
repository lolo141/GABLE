-- Gable · Adjuntos en el chat y en los temas: PDF (facturas, planos…) y documentos de la obra.

alter table public.chat_messages
  add column file_path text,
  add column file_name text,
  add column file_mime text,
  add column file_size bigint,
  add column document_id uuid references public.documents (id) on delete set null;

alter table public.issue_comments
  add column file_path text,
  add column file_name text,
  add column file_mime text,
  add column file_size bigint,
  add column document_id uuid references public.documents (id) on delete set null;

-- Un comentario puede ser solo un adjunto.
alter table public.issue_comments drop constraint if exists issue_comments_check;
alter table public.issue_comments add constraint issue_comments_not_empty
  check (coalesce(length(trim(body)), 0) > 0 or photo_path is not null or file_path is not null or document_id is not null);

-- Ampliar el tipo de mensaje del chat.
alter type public.chat_kind add value if not exists 'archivo';
alter type public.chat_kind add value if not exists 'documento';

-- Compartir un documento en el chat solo si el propietario puede verlo; en un tema, si quien comenta lo ve.
drop policy chat_insert on public.chat_messages;
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_project_member(project_id)
    and kind <> 'sistema'
    and (issue_id is null or exists (
      select 1 from public.issues i where i.id = issue_id and i.project_id = chat_messages.project_id and i.client_visible))
    and (milestone_id is null or exists (
      select 1 from public.milestones m where m.id = milestone_id and m.project_id = chat_messages.project_id and m.client_visible))
    and (document_id is null or exists (
      select 1 from public.documents d where d.id = document_id and d.project_id = chat_messages.project_id and d.client_visible and d.deleted_at is null))
    and (file_path is null or file_path like project_id::text || '/chat/%')
  );

drop policy issue_comments_insert on public.issue_comments;
create policy issue_comments_insert on public.issue_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_see_issue(issue_id)
              and project_id = (select i.project_id from public.issues i where i.id = issue_id)
              and (document_id is null or public.can_see_document(document_id))
              and (file_path is null or file_path like project_id::text || '/issues/' || issue_id::text || '/%'));
