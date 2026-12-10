-- Tests: comentarios en planos.
begin;
create extension if not exists pgtap;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'jefa@constructora.test', '{"full_name":"Marta Ibáñez"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test', '{}'),
  ('00000000-0000-0000-0000-0000000000e1', 'otro@otro.test', '{}');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Constructora');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select lives_ok($$insert into public.documents (id, project_id, title, category, client_visible) values
  ('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Planta reformada', 'plano', true),
  ('60000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Plano de estructura', 'plano', false)$$, 'la jefa de obra sube planos');
select lives_ok($$insert into public.document_comments (document_id, body) values ('60000000-0000-0000-0000-000000000001', 'Ojo con la cota del baño')$$, 'la jefa de obra comenta un plano');
select is((select project_id from public.document_comments limit 1), '20000000-0000-0000-0000-000000000001'::uuid, 'la obra se toma del plano');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select lives_ok($$insert into public.document_comments (document_id, body) values ('60000000-0000-0000-0000-000000000001', '¿Se puede mover el enchufe?')$$, 'el propietario comenta un plano compartido');
select throws_ok($$insert into public.document_comments (document_id, body) values ('60000000-0000-0000-0000-000000000002', 'hola')$$, '42501', null, 'pero no uno interno');
select is((select count(*)::int from public.document_comments), 2, 've la conversación del plano compartido');
select is((select comments from public.document_comment_counts('20000000-0000-0000-0000-000000000001') where document_id = '60000000-0000-0000-0000-000000000001'), 2, 'contador de comentarios');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true);
set local role authenticated;
select is((select count(*)::int from public.document_comments), 0, 'alguien ajeno no ve nada');

select * from finish();
rollback;
