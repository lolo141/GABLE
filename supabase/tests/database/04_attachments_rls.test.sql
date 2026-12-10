-- Tests de RLS: adjuntos y documentos compartidos en chat y temas.
begin;
create extension if not exists pgtap;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');
insert into public.documents (id, project_id, title, client_visible) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Planta', true),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Mediciones', false);
insert into public.issues (id, project_id, number, kind, title, client_visible, created_by) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'decision', 'Azulejo', true, '00000000-0000-0000-0000-0000000000a1');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select lives_ok($$insert into public.chat_messages (project_id, author_id, kind, document_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'documento', '30000000-0000-0000-0000-000000000001')$$, 'compartir un plano visible en el chat');
select throws_ok($$insert into public.chat_messages (project_id, author_id, kind, document_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'documento', '30000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'no se comparte en el chat un documento interno');
select lives_ok($$insert into public.issue_comments (issue_id, project_id, author_id, file_path, file_name, file_mime) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1',
   '20000000-0000-0000-0000-000000000001/issues/40000000-0000-0000-0000-000000000001/x.pdf', 'presupuesto.pdf', 'application/pdf')$$, 'comentario solo con un PDF');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select lives_ok($$insert into public.chat_messages (project_id, author_id, kind, file_path, file_name, file_mime) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'archivo',
   '20000000-0000-0000-0000-000000000001/chat/factura.pdf', 'factura-fontanero.pdf', 'application/pdf')$$, 'el propietario adjunta un PDF en el chat');
select throws_ok($$insert into public.chat_messages (project_id, author_id, kind, file_path) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'archivo', '99999999-0000-0000-0000-000000000000/chat/x.pdf')$$,
  '42501', null, 'el adjunto debe estar en la carpeta de la obra');
select throws_ok($$insert into public.issue_comments (issue_id, project_id, author_id, document_id) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', '30000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'el propietario no puede citar un documento interno');
select throws_ok($$insert into public.issue_comments (issue_id, project_id, author_id) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1')$$,
  '23514', null, 'un comentario vacío no vale');

select * from finish();
rollback;
