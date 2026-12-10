-- Facturas de obra: las sube el equipo, el propietario avisa del pago y el equipo lo confirma.
begin;
create extension if not exists pgtap;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'jefe@estudio.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'colab@estudio.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test');
update public.profiles set full_name = 'Paco Obrero' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set full_name = 'Lucía F' where id = '00000000-0000-0000-0000-0000000000f1';
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.projects (id, org_id, name, contract_amount) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1', 1000);
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'colaborador'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');
insert into public.client_payments (project_id, concept, amount, vat_pct, kind) values
  ('20000000-0000-0000-0000-000000000001', 'Firma', 100, 10, 'plazo');

-- Un colaborador sube la factura de Obramat.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
set local role authenticated;
select lives_ok($$insert into public.client_payments (id, project_id, kind, supplier, concept, amount, vat_pct, created_by, invoice_path) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'factura', 'Obramat', 'Material de fontanería', 245.30, 0,
   '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000001/invoices/50000000-0000-0000-0000-000000000001/ticket.jpg')$$,
  'el colaborador sube una factura');
select throws_ok($$insert into public.client_payments (project_id, kind, concept, amount, created_by) values
  ('20000000-0000-0000-0000-000000000001', 'plazo', 'Otro plazo', 10, '00000000-0000-0000-0000-0000000000c1')$$, '42501', null, 'pero no crea plazos del contrato');
select throws_ok($$insert into public.client_payments (project_id, kind, concept, amount, created_by, paid_at) values
  ('20000000-0000-0000-0000-000000000001', 'factura', 'Ya pagada', 10, '00000000-0000-0000-0000-0000000000c1', current_date)$$, '42501', null, 'ni la da por pagada');
reset role;
select is((select body from public.chat_messages where kind = 'sistema' order by created_at desc limit 1),
  'Paco ha subido una factura de Obramat · 245,30 € · pendiente de abonar', 'aviso en el chat');

-- El propietario la ve, no puede editarla, y avisa de que la ha pagado.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is((select pending_total from public.invoice_summary('20000000-0000-0000-0000-000000000001')), 245.30::numeric, 'pendiente de abonar');
select is((select pending from public.payment_summary('20000000-0000-0000-0000-000000000001')), 110.00::numeric, 'el resumen del contrato no mezcla facturas');
update public.client_payments set paid_at = current_date where id = '50000000-0000-0000-0000-000000000001';
select is((select paid_at from public.client_payments where id = '50000000-0000-0000-0000-000000000001'), null, 'el propietario no la marca como pagada directamente');
select lives_ok($$select public.report_invoice_paid('50000000-0000-0000-0000-000000000001', 'Transferencia hoy')$$, 'avisa de que la ha pagado');
select throws_ok($$select public.report_invoice_paid('50000000-0000-0000-0000-000000000001', null, 'otra-obra/x.pdf')$$, 'P0001', null, 'el justificante debe ir en su carpeta');
reset role;
select ok(exists(select 1 from public.chat_messages where kind = 'sistema'
  and body = 'Lucía ha pagado la factura de Obramat · 245,30 € · falta confirmarlo'), 'aviso del pago');

-- El jefe de obra confirma; el colaborador no podría.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
set local role authenticated;
update public.client_payments set paid_at = current_date where id = '50000000-0000-0000-0000-000000000001';
select is((select paid_at from public.client_payments where id = '50000000-0000-0000-0000-000000000001'), null, 'el colaborador no confirma pagos');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
set local role authenticated;
select lives_ok($$update public.client_payments set paid_at = current_date where id = '50000000-0000-0000-0000-000000000001'$$, 'el jefe de obra confirma el pago');
select is((select paid_total from public.invoice_summary('20000000-0000-0000-0000-000000000001')), 245.30::numeric, 'queda pagada');
reset role;

select * from finish();
rollback;
