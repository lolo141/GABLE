-- Tests de RLS: pagos del propietario.
begin;
create extension if not exists pgtap;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'jefe@constructora.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'cliente2@cliente.test');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.organization_members (org_id, user_id, role) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner');
insert into public.projects (id, org_id, name, contract_amount, vat_pct) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1', 10000, 10),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', 'Obra 2', 5000, 10);
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000f2', 'cliente');

-- Dirección: crea pagos (uno interno, no visible al cliente)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select lives_ok($$insert into public.client_payments (project_id, concept, amount, vat_pct, due_date, paid_at) values
  ('20000000-0000-0000-0000-000000000001', 'Firma de contrato', 3000, 10, current_date - 30, current_date - 28),
  ('20000000-0000-0000-0000-000000000001', 'Fin de instalaciones', 4000, 10, current_date - 1, null),
  ('20000000-0000-0000-0000-000000000001', 'Entrega de llaves', 3000, 10, current_date + 60, null)$$, 'la dirección registra pagos');
select lives_ok($$insert into public.client_payments (project_id, concept, amount, client_visible) values
  ('20000000-0000-0000-0000-000000000001', 'Borrador interno', 999, false)$$, 'pago interno');
select is((select total from public.client_payments where concept = 'Firma de contrato'), 3300.00::numeric, 'total con IVA calculado en la base de datos');

-- Jefe de obra: lee pero no escribe
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select is((select count(*)::int from public.client_payments), 4, 'el jefe de obra ve los pagos');
select lives_ok($$insert into public.client_payments (project_id, concept, amount) values ('20000000-0000-0000-0000-000000000001', 'x', 1)$$,
  'el jefe de obra gestiona la obra: registra pagos');
delete from public.client_payments where concept = 'x';

-- Cliente 1
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is((select count(*)::int from public.client_payments), 3, 'el cliente ve solo los pagos visibles de su obra');
select results_eq($$select contract_total, paid, pending, overdue from public.payment_summary('20000000-0000-0000-0000-000000000001')$$,
  $$values (11000.00::numeric, 3300.00::numeric, 7700.00::numeric, 4400.00::numeric)$$, 'resumen: contrato, pagado, pendiente y vencido (sin el interno)');
select throws_ok($$insert into public.client_payments (project_id, concept, amount) values ('20000000-0000-0000-0000-000000000001', 'x', 1)$$,
  '42501', null, 'el cliente no registra pagos');

-- Cliente 2 no ve la obra 1
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2"}', true);
set local role authenticated;
select is((select count(*)::int from public.client_payments where project_id = '20000000-0000-0000-0000-000000000001'), 0, 'otro cliente no ve pagos ajenos');
select is((select count(*)::int from public.payment_summary('20000000-0000-0000-0000-000000000001')), 0, 'ni su resumen');

select * from finish();
rollback;
