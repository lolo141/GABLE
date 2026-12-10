-- Tests: hitos de fase, recálculo del avance y aviso en el chat.
begin;
create extension if not exists pgtap;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test', '{"full_name":"Ana Ruiz"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'jefe@constructora.test', '{"full_name":"Jorge Martín"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test', '{}');
update public.profiles set full_name = 'Jorge Martín' where id = '00000000-0000-0000-0000-0000000000d1';
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');
insert into public.milestones (id, project_id, name, start_date, end_date) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Baño', '2026-12-01', '2026-12-31');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select lives_ok($$insert into public.milestone_tasks (milestone_id, name, sort) values
  ('50000000-0000-0000-0000-000000000001', 'Desmontar sanitarios', 0),
  ('50000000-0000-0000-0000-000000000001', 'Fontanería', 1),
  ('50000000-0000-0000-0000-000000000001', 'Alicatado', 2),
  ('50000000-0000-0000-0000-000000000001', 'Montar sanitarios', 3)$$, 'el jefe de obra crea hitos');
select is((select project_id from public.milestone_tasks limit 1), '20000000-0000-0000-0000-000000000001'::uuid, 'la obra se toma de la fase');
select lives_ok($$update public.milestone_tasks set done_at = now() where name = 'Desmontar sanitarios'$$, 'el jefe de obra marca un hito');
select is((select progress_pct from public.milestones where id = '50000000-0000-0000-0000-000000000001'), 25.00::numeric, 'la fase pasa al 25 %');
select is((select done_by from public.milestone_tasks where name = 'Desmontar sanitarios'), '00000000-0000-0000-0000-0000000000d1'::uuid, 'queda quién lo marcó');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is((select count(*)::int from public.milestone_tasks), 4, 'el propietario ve los hitos de fases visibles');
select is((select body from public.chat_messages where kind = 'sistema' limit 1), 'Jorge ha completado «Desmontar sanitarios» · Baño al 25 %', 'aviso en el chat');
create function pg_temp.affected(p_sql text) returns int language plpgsql as $f$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $f$;
select is(pg_temp.affected($$update public.milestone_tasks set done_at = now()$$), 0, 'el propietario no puede marcar hitos');

select * from finish();
rollback;
