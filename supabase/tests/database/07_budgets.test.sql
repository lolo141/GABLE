-- Fase (b): presupuesto, importación, totales y lo que ve cada rol.
begin;
create extension if not exists pgtap;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'jefe@estudio.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'colab@estudio.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.projects (id, org_id, name, vat_pct) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1', 10);
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'colaborador'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

-- El jefe de obra importa un BC3 ya leído en el navegador.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
set local role authenticated;
select lives_ok($$select public.import_budget('20000000-0000-0000-0000-000000000001', 'Proyecto de ejecución', 'bc3', '{"program":"Presto"}',
  '[{"code":"01","title":"DEMOLICIONES","items":[{"code":"D1","unit":"m2","short_description":"Demolición alicatado","quantity":140,"unit_price":12.5},
                                              {"code":"D2","unit":"ud","short_description":"Desmontaje sanitarios","quantity":6,"unit_price":45}]},
    {"code":"02","title":"ALBAÑILERÍA","items":[{"code":"A2","unit":"m2","short_description":"Falso techo","quantity":200,"unit_price":20}],
     "chapters":[{"code":"0201","title":"Tabiquería","items":[{"code":"A1","unit":"m2","short_description":"Tabique PYL","quantity":250,"unit_price":30.45}]}]}]')$$,
  'el jefe de obra importa un presupuesto');
reset role;
select is((select total_amount from public.budgets where project_id = '20000000-0000-0000-0000-000000000001'), 13632.50::numeric(14,2), 'total del presupuesto');
select is((select total_amount from public.budget_chapters where code = '02' and project_id = '20000000-0000-0000-0000-000000000001'), 11612.50::numeric(14,2), 'el capítulo suma sus subcapítulos');
select is((select contract_amount from public.projects where id = '20000000-0000-0000-0000-000000000001'), 13632.50::numeric(14,2), 'el vigente fija el importe de contrato');
select is((select version from public.budgets where project_id = '20000000-0000-0000-0000-000000000001'), 1, 'primera versión');

-- Editar una partida recalcula capítulo, presupuesto y obra.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
set local role authenticated;
select lives_ok($$update public.budget_items set quantity = 150 where code = 'D1' and project_id = '20000000-0000-0000-0000-000000000001'$$, 'el jefe de obra edita una medición');
reset role;
select is((select total_amount from public.budget_chapters where code = '01' and project_id = '20000000-0000-0000-0000-000000000001'), 2145.00::numeric(14,2), 'recalcula el capítulo');
select is((select contract_amount from public.projects where id = '20000000-0000-0000-0000-000000000001'), 13757.50::numeric(14,2), 'y el contrato');

-- Copia de versión: no toca la vigente.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select isnt(public.copy_budget((select id from public.budgets where version = 1 and project_id = '20000000-0000-0000-0000-000000000001')), null, 'la dirección copia una versión');
reset role;
select is((select total_amount from public.budgets where version = 2 and project_id = '20000000-0000-0000-0000-000000000001'), 13757.50::numeric(14,2), 'la copia tiene el mismo total');
select is((select count(*)::int from public.budget_items where budget_id = (select id from public.budgets where version = 2 and project_id = '20000000-0000-0000-0000-000000000001')), 4, 'y las mismas partidas');

-- El colaborador lo ve pero no lo edita; el propietario no ve partidas, solo capítulos con IVA.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
set local role authenticated;
select throws_ok($$select public.import_budget('20000000-0000-0000-0000-000000000001', 'X', 'manual', '{}', '[{"title":"A"}]')$$, '42501', null, 'el colaborador no importa');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is((select count(*)::int from public.budget_items), 0, 'el propietario no ve las partidas');
select is((select string_agg(title || '=' || total_with_vat, ', ' order by sort) from public.client_budget_summary('20000000-0000-0000-0000-000000000001')),
  'DEMOLICIONES=2359.50, ALBAÑILERÍA=12773.75', 'el propietario ve capítulos con IVA');
reset role;

select * from finish();
rollback;
