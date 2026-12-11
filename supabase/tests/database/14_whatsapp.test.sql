-- Tests: avisos por WhatsApp al propietario y enrutado de sus respuestas al módulo que toca.
begin;
create extension if not exists pgtap;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'jefa@constructora.test', '{"full_name":"Marta Gil"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'lucia@cliente.test', '{"full_name":"Lucía Pérez"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'sin-wa@cliente.test', '{}');
update public.profiles set phone_e164 = '+34600111222', whatsapp_opt_in_at = now() where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set phone_e164 = '+34600333444' where id = '00000000-0000-0000-0000-0000000000f2';
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Constructora');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Reforma 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f2', 'cliente');
insert into public.zones (id, project_id, name) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Cocina');
insert into public.issues (id, project_id, kind, title, zone_id, client_visible, created_by) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'decision', 'Encimera', '30000000-0000-0000-0000-000000000001', true, '00000000-0000-0000-0000-0000000000d1'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'decision', 'Grifería', null, true, '00000000-0000-0000-0000-0000000000d1');

-- Salida
select is((select count(*)::int from public.wa_outbox where issue_id = '40000000-0000-0000-0000-000000000001'), 1,
  'un tema nuevo avisa solo al propietario que aceptó WhatsApp');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
insert into public.issue_comments (issue_id, project_id, author_id, body)
  values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'Te dejo las muestras');
insert into public.chat_messages (project_id, author_id, body) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'Mañana entra el fontanero');
reset role;
select is((select header from public.wa_outbox where issue_comment_id is not null), '*Cocina · Encimera* #T1', 'la cabecera dice estancia, tema y referencia');
select is((select body from public.wa_outbox where issue_comment_id is not null), 'Marta: Te dejo las muestras', 'el cuerpo lleva quién escribe');
select is((select header from public.wa_outbox where chat_message_id is not null), '*Chat de la reforma*', 'el chat general sale con su cabecera');
select is((select header from public.wa_outbox where issue_id = '40000000-0000-0000-0000-000000000002'), '*Toda la casa · Grifería* #T2', 'sin estancia es Toda la casa');

-- Lo que escribe el propietario no rebota hacia él.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
insert into public.chat_messages (project_id, author_id, body) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'Vale');
select is((select count(*)::int from public.wa_outbox), 0, 'el propietario no ve la cola de salida');
reset role;
select is((select count(*)::int from public.wa_outbox where body like '%Vale%'), 0, 'lo del propietario no se le reenvía');

-- Marcamos como enviados: el de Grifería es el más reciente.
update public.wa_outbox set status = 'enviado', sent_at = now() - interval '2 hours', wa_message_id = 'wamid.encimera' where issue_comment_id is not null;
update public.wa_outbox set status = 'enviado', sent_at = now() - interval '3 hours', wa_message_id = 'wamid.chat' where chat_message_id is not null;
update public.wa_outbox set status = 'enviado', sent_at = now() - interval '1 hour', wa_message_id = 'wamid.griferia' where issue_id = '40000000-0000-0000-0000-000000000002';
update public.wa_outbox set status = 'enviado', sent_at = now() - interval '5 hours', wa_message_id = 'wamid.encimera0' where issue_id = '40000000-0000-0000-0000-000000000001' and issue_comment_id is null;

-- Entrada
select is(public.wa_route_inbound('in1', '+34600111222', 'Cuarzo blanco', 'wamid.encimera')->>'reason', 'cita', 'citando un aviso va a su tema');
select is((select count(*)::int from public.issue_comments where issue_id = '40000000-0000-0000-0000-000000000001' and channel = 'whatsapp' and body = 'Cuarzo blanco'), 1, 'la respuesta queda en el tema Encimera');
select is(public.wa_route_inbound('in2', '+34600111222', 'Sobre el #T1: mejor mate', null)->>'reason', 'referencia', '#T1 en el texto va a ese tema');
select is(public.wa_route_inbound('in3', '+34600111222', 'Negro mate', null)->>'issue_id', '40000000-0000-0000-0000-000000000002', 'sin citar va al último aviso de las 24 h');
select is(public.wa_route_inbound('in4', '+34600111222', 'Os veo el viernes', 'wamid.chat')->>'table', 'chat_messages', 'citando el chat general va al chat');
select is(public.wa_route_inbound('in1', '+34600111222', 'Cuarzo blanco', 'wamid.encimera')->>'duplicado', 'true', 'un reintento de Meta no duplica');
update public.wa_outbox set sent_at = now() - interval '2 days';
select is(public.wa_route_inbound('in5', '+34600111222', 'Hola', null)->>'reason', 'general', 'sin contexto reciente va al chat general');
select is(public.wa_route_inbound('in7', '+34600111222', '', 'wamid.encimera')->>'reason', 'cita', 'una foto sin texto también se guarda');
select is(public.wa_route_inbound('in6', '+34999999999', 'Hola', null)->>'reason', 'desconocido', 'un número desconocido no entra en ninguna reforma');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select throws_ok($$select public.wa_route_inbound('x', '+34600111222', 'hack', null)$$, '42501', null, 'solo el servidor enruta mensajes');
reset role;

select * from finish();
rollback;
