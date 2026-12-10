-- Tests: alta de obra desde el contrato (setup_project).
begin;
create extension if not exists pgtap;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'jefe@constructora.test', '{"full_name":"Jorge Martín"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test', '{}');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Constructora');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select is(public.setup_project('20000000-0000-0000-0000-000000000001', 'integral', 'transferencia', 10, '2026-09-28',
  '{"source":"contrato.pdf"}'::jsonb,
  '[{"concept":"A la firma del contrato","amount":12960,"due_date":"2026-09-28"},{"concept":"A la entrega de llaves","amount":6480}]'::jsonb), 2,
  'el jefe de obra configura la obra y crea 2 plazos');
reset role;
select is((select scope from public.projects where id = '20000000-0000-0000-0000-000000000001'), 'integral', 'guarda el alcance');
set local role authenticated;
select lives_ok($$select public.setup_project('20000000-0000-0000-0000-000000000001', p_start_date => '2027-01-11', p_planned_end_date => '2027-04-16', p_current_phase => 'Demoliciones')$$, 'fija fechas y fase actual');
reset role;
select is((select planned_end_date from public.projects where id = '20000000-0000-0000-0000-000000000001'), '2027-04-16'::date, 'guarda el fin previsto');
select is((select payment_method from public.projects where id = '20000000-0000-0000-0000-000000000001'), 'transferencia', 'guarda la forma de pago');
select is((select total from public.client_payments where concept = 'A la firma del contrato'), 14256.00::numeric, 'el plazo lleva el IVA de la obra');
select is((select sort from public.client_payments where concept = 'A la entrega de llaves'), 1, 'los plazos quedan en orden');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select throws_ok($$select public.setup_project('20000000-0000-0000-0000-000000000001', 'parcial')$$, '42501', null, 'el propietario no puede configurar la obra');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select throws_ok($$select public.setup_project('20000000-0000-0000-0000-000000000001', 'chalet')$$, '23514', null, 'el alcance solo puede ser integral o parcial');

select * from finish();
rollback;
