-- Tests: prueba gratis, límite de reformas por plan y campos de Stripe protegidos.
begin;
create extension if not exists pgtap;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'jefe@reformas.test', '{"full_name":"Jefe"}');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-0000000000b1', 'Reformas B');
insert into public.organization_members (org_id, user_id, role) values ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'owner');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select is((public.org_billing('10000000-0000-0000-0000-0000000000b1')->>'plan'), 'prueba', 'empieza en prueba gratis');
select ok((public.org_billing('10000000-0000-0000-0000-0000000000b1')->>'ok')::boolean, 'la prueba deja crear reformas');
select lives_ok($$ select public.create_project('10000000-0000-0000-0000-0000000000b1', 'R1') $$, 'reforma 1');
select lives_ok($$ select public.create_project('10000000-0000-0000-0000-0000000000b1', 'R2') $$, 'reforma 2');
select lives_ok($$ select public.create_project('10000000-0000-0000-0000-0000000000b1', 'R3') $$, 'reforma 3');
select throws_like($$ select public.create_project('10000000-0000-0000-0000-0000000000b1', 'R4') $$, '%admite 3 reformas%', 'la prueba admite 3 reformas activas');
select throws_ok($$ update public.organizations set plan = 'empresa', subscription_status = 'active' where id = '10000000-0000-0000-0000-0000000000b1' $$,
  '42501', 'La suscripción solo se cambia desde Stripe', 'el usuario no puede ponerse un plan a mano');
reset role;

-- Stripe (service role) activa el plan Estudio.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.organizations set plan = 'estudio', subscription_status = 'active' where id = '10000000-0000-0000-0000-0000000000b1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.create_project('10000000-0000-0000-0000-0000000000b1', 'R4') $$, 'con plan Estudio puede seguir creando');
reset role;

-- Prueba caducada y sin plan: no deja crear.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.organizations set plan = 'prueba', subscription_status = 'trialing', trial_ends_at = now() - interval '1 day' where id = '10000000-0000-0000-0000-0000000000b1';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;
select throws_like($$ select public.create_project('10000000-0000-0000-0000-0000000000b1', 'R5') $$, '%prueba gratis ha terminado%', 'sin suscripción no crea reformas');
select is((select count(*)::int from public.projects where org_id = '10000000-0000-0000-0000-0000000000b1'), 4, 'pero sigue viendo las que tiene');
reset role;

select * from finish();
rollback;
