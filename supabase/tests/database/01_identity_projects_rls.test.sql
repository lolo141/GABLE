-- Tests de RLS de la fase (a): organizaciones, obras, equipo, invitaciones.
-- Se ejecutan con `supabase test db` o con supabase/tests/run-local.sh.
begin;
create extension if not exists pgtap;
select plan(25);

-- ---------------------------------------------------------------------------
-- Datos de prueba (como superusuario, sin RLS)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana@estudio.test'),      -- owner org A, directora
  ('00000000-0000-0000-0000-0000000000b1', 'bea@estudio.test'),      -- miembro org A, sin obras
  ('00000000-0000-0000-0000-0000000000c1', 'colab@estudio.test'),    -- miembro org A, colaborador obra 1
  ('00000000-0000-0000-0000-0000000000d1', 'jorge@constructora.test'), -- miembro org B, jefe de obra obra 1
  ('00000000-0000-0000-0000-0000000000e1', 'eva@constructora.test'), -- owner org B, sin obras
  ('00000000-0000-0000-0000-0000000000f1', 'carla@cliente.test'),    -- cliente obra 1
  ('00000000-0000-0000-0000-0000000000f2', 'diego@cliente.test');    -- cliente obra 2

insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'Estudio A'),
  ('10000000-0000-0000-0000-00000000000b', 'Constructora B');

insert into public.organization_members (org_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', 'member'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'member'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000d1', 'member'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000e1', 'owner');

create temp table ids (k text primary key, v uuid);

-- Ejecuta un UPDATE/DELETE con el rol actual y devuelve cuántas filas tocó.
create function pg_temp.affected(p_sql text) returns int language plpgsql as $f$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $f$;
grant all on ids to authenticated;

-- ---------------------------------------------------------------------------
-- La directora crea dos obras y monta el equipo
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;

insert into ids values ('p1', public.create_project('10000000-0000-0000-0000-00000000000a', 'Obra 1', 'reforma'));
insert into ids values ('p2', public.create_project('10000000-0000-0000-0000-00000000000a', 'Obra 2', 'obra_nueva'));

select lives_ok($$
  insert into public.project_members (project_id, user_id, role, org_id) values
    ((select v from ids where k = 'p1'), '00000000-0000-0000-0000-0000000000d1', 'jefe_obra', '10000000-0000-0000-0000-00000000000b'),
    ((select v from ids where k = 'p1'), '00000000-0000-0000-0000-0000000000c1', 'colaborador', '10000000-0000-0000-0000-00000000000a'),
    ((select v from ids where k = 'p1'), '00000000-0000-0000-0000-0000000000f1', 'cliente', null),
    ((select v from ids where k = 'p2'), '00000000-0000-0000-0000-0000000000f2', 'cliente', null)
$$, 'La directora puede añadir miembros a sus obras');

select is((select count(*) from public.projects)::int, 2, 'La directora ve sus 2 obras');

select lives_ok($$
  insert into public.project_invitations (project_id, email, role, invited_by)
  values ((select v from ids where k = 'p2'), 'nuevo@cliente.test', 'cliente', auth.uid())
$$, 'La directora puede invitar a un cliente');

select ok((select count(*) from public.activity_log) > 0, 'El equipo interno ve el registro de actividad');

select throws_ok($$ update public.activity_log set action = 'x' $$, '42501', null,
  'Nadie puede editar el registro de actividad');

reset role;

-- ---------------------------------------------------------------------------
-- Colaboración entre organizaciones
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;

select results_eq($$ select name from public.projects $$, $$ values ('Obra 1') $$,
  'El jefe de obra de otra organización ve solo la obra a la que le invitaron');
select lives_ok($$
  insert into public.project_members (project_id, user_id, role)
  values ((select v from ids where k = 'p1'), '00000000-0000-0000-0000-0000000000e1', 'colaborador')
$$, 'El jefe de obra gestiona la obra: puede añadir miembros');
-- Lo deshace para que el resto de pruebas partan del mismo equipo.
delete from public.project_members where project_id = (select v from ids where k = 'p1') and user_id = '00000000-0000-0000-0000-0000000000e1';
select is((select count(*) from public.organizations)::int, 1,
  'El jefe de obra no ve la organización del estudio por colaborar en una obra');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true);
set local role authenticated;
select is((select count(*) from public.projects)::int, 0,
  'La owner de la constructora no ve obras de otra organización aunque un empleado suyo colabore');
select throws_ok($$ select public.create_project('10000000-0000-0000-0000-00000000000a', 'Intrusa') $$,
  '42501', null, 'No se pueden crear obras en una organización ajena');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
set local role authenticated;
select is((select count(*) from public.projects)::int, 0,
  'Un miembro sin rol en la obra y sin ser admin no la ve');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
set local role authenticated;
select is(pg_temp.affected($$ update public.projects set name = 'Hack' $$), 0,
  'El colaborador no puede editar la obra');
reset role;

-- ---------------------------------------------------------------------------
-- Cliente
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;

select results_eq($$ select name from public.projects $$, $$ values ('Obra 1') $$,
  'El cliente ve solo su obra');
select is(pg_temp.affected($$ update public.projects set contract_amount = 1 $$), 0,
  'El cliente no puede editar la obra');
select throws_ok($$
  insert into public.project_members (project_id, user_id, role)
  values ((select v from ids where k = 'p1'), '00000000-0000-0000-0000-0000000000f2', 'cliente')
$$, '42501', null, 'El cliente no puede añadir miembros');
select is((select count(*) from public.activity_log)::int, 0, 'El cliente no ve el registro de actividad');
select is((select count(*) from public.project_invitations)::int, 0, 'El cliente no ve invitaciones');
select is((select count(*) from public.organizations)::int, 0, 'El cliente no ve organizaciones');
select ok(exists(select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  'El cliente ve el perfil de su jefe de obra');
select ok(not exists(select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  'El cliente no ve perfiles ajenos a su obra');
select throws_ok($$
  insert into public.zones (project_id, name) values ((select v from ids where k = 'p1'), 'Cocina')
$$, '42501', null, 'El cliente no puede crear zonas');
reset role;

-- ---------------------------------------------------------------------------
-- Invitación aceptada por magic link
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f3', 'Nuevo@Cliente.test');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3"}', true);
set local role authenticated;
select is((select count(*) from public.projects)::int, 0, 'Antes de aceptar, el invitado no ve nada');
select is(public.claim_invitations(), 1, 'Al entrar con su email se acepta la invitación');
select results_eq($$ select name from public.projects $$, $$ values ('Obra 2') $$,
  'Tras aceptar, el cliente ve su obra');
reset role;

-- ---------------------------------------------------------------------------
-- Anónimo
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.projects $$, '42501', null, 'Un usuario anónimo no puede leer obras');
reset role;

select * from finish();
rollback;
