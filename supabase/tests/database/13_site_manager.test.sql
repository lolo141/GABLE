-- Tests: la jefa o jefe de obra gestiona la obra (invita, edita la obra, lleva pagos).
begin;
create extension if not exists pgtap;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'jefa@constructora.test', '{"full_name":"Marta Gil"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'colab@constructora.test', '{}'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test', '{}');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Constructora');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'colaborador'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select lives_ok($$insert into public.project_invitations (project_id, email, role, invited_by)
  values ('20000000-0000-0000-0000-000000000001', 'nuevo@cliente.test', 'cliente', '00000000-0000-0000-0000-0000000000d1')$$, 'la jefa de obra invita al propietario');
select lives_ok($$update public.projects set current_phase = 'Tabiquería' where id = '20000000-0000-0000-0000-000000000001'$$, 'la jefa de obra edita la obra');
select lives_ok($$insert into public.client_payments (project_id, concept, amount, vat_pct, client_visible)
  values ('20000000-0000-0000-0000-000000000001', 'Plazo extra', 1000, 10, true)$$, 'la jefa de obra crea un plazo de pago');
reset role;
select is((select current_phase from public.projects where id = '20000000-0000-0000-0000-000000000001'), 'Tabiquería', 'la fase se ha guardado');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
set local role authenticated;
select throws_ok($$insert into public.project_invitations (project_id, email, role, invited_by)
  values ('20000000-0000-0000-0000-000000000001', 'otro@cliente.test', 'cliente', '00000000-0000-0000-0000-0000000000c1')$$, '42501', null, 'un colaborador no invita');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select throws_ok($$insert into public.project_invitations (project_id, email, role, invited_by)
  values ('20000000-0000-0000-0000-000000000001', 'amigo@cliente.test', 'cliente', '00000000-0000-0000-0000-0000000000f1')$$, '42501', null, 'el propietario no invita');
update public.projects set current_phase = 'Otra' where id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select current_phase from public.projects where id = '20000000-0000-0000-0000-000000000001'), 'Tabiquería', 'el propietario no edita la obra');

select * from finish();
rollback;
