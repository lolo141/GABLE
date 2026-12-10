-- Tests: personalización por empresa.
begin;
create extension if not exists pgtap;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test', '{"full_name":"Ana Ruiz"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test', '{}'),
  ('00000000-0000-0000-0000-0000000000e1', 'otro@otro.test', '{}');
insert into public.organizations (id, name, brand_color, settings) values
  ('10000000-0000-0000-0000-00000000000a', 'Estudio A', '#1F4E5F', '{"internal_note":"no para clientes","welcome":"Hola"}');
insert into public.organization_members (org_id, user_id, role) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

create function pg_temp.affected(p_sql text) returns int language plpgsql as $f$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $f$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select is(pg_temp.affected($$update public.organizations set accent_color = '#B5562B',
  settings = settings || '{"owner_blocks":[{"key":"pagos","visible":true}]}' where id = '10000000-0000-0000-0000-00000000000a'$$), 1, 'la dueña de la empresa guarda la personalización');
select throws_ok($$update public.organizations set accent_color = 'rojo' where id = '10000000-0000-0000-0000-00000000000a'$$, '23514', null, 'el color tiene que ser #RRGGBB');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is(public.project_branding('20000000-0000-0000-0000-000000000001')->>'accent_color', '#B5562B', 'el propietario ve la marca de su obra');
select ok(not (public.project_branding('20000000-0000-0000-0000-000000000001') ? 'internal_note'), 'pero no las notas internas');
select is(pg_temp.affected($$update public.organizations set brand_color = '#000000'$$), 0, 'el propietario no puede cambiarla');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true);
set local role authenticated;
select is(public.project_branding('20000000-0000-0000-0000-000000000001'), null, 'alguien ajeno no ve nada');

select * from finish();
rollback;
