-- Enlace de la obra (tipo Tricount): lo crea el equipo y quien lo abre se une con su email.
begin;
create extension if not exists pgtap;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'jefe@estudio.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'pareja@cliente.test');
update public.profiles set full_name = 'Jorge Martín' where id = '00000000-0000-0000-0000-0000000000b1';
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.projects (id, org_id, name, city) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1', 'Madrid');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

-- El jefe de obra crea el enlace.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
set local role authenticated;
select lives_ok($$insert into public.project_join_links (project_id, code) values ('20000000-0000-0000-0000-000000000001', 'abc123abc123abcd')$$, 'el jefe de obra crea el enlace');
select throws_ok($$insert into public.project_join_links (project_id, role) values ('20000000-0000-0000-0000-000000000001', 'director')$$,
  '23514', null, 'el enlace no puede dar rol de dirección');
reset role;

-- El propietario no puede crear enlaces ni verlos.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select throws_ok($$insert into public.project_join_links (project_id) values ('20000000-0000-0000-0000-000000000001')$$, '42501', null, 'el propietario no crea enlaces');
select is((select count(*)::int from public.project_join_links), 0, 'el propietario no ve el código');
reset role;

-- Sin sesión: vista previa y petición de acceso.
set local role anon;
select is((select public.join_link_info('abc123abc123abcd')->>'project_name'), 'Obra 1', 'cualquiera con el enlace ve el nombre de la obra');
select is((select public.join_link_info('abc123abc123abcd')->>'invited_by'), 'Jorge', 'y quién le invita');
select is(public.join_link_info('nope'), null, 'un código falso no devuelve nada');
select is(public.join_link_request('abc123abc123abcd', 'Marta', 'Pareja@Cliente.test'), '20000000-0000-0000-0000-000000000001'::uuid, 'pide unirse con su email');
reset role;

-- Al abrir el magic link, claim_invitations la añade como propietaria.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2"}', true);
set local role authenticated;
select is(public.claim_invitations(), 1, 'al entrar se acepta la invitación');
reset role;
select is((select role::text from public.project_members where user_id = '00000000-0000-0000-0000-0000000000f2'), 'cliente', 'ya es propietaria de la obra');

-- Regenerar el enlace invalida el anterior.
update public.project_join_links set revoked_at = now() where code = 'abc123abc123abcd';
set local role anon;
select throws_ok($$select public.join_link_request('abc123abc123abcd', 'Otro', 'otro@x.test')$$, 'P0001', null, 'un enlace regenerado deja de funcionar');
reset role;

select * from finish();
rollback;
