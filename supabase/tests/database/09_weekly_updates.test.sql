-- Tests: resumen semanal e historias.
begin;
create extension if not exists pgtap;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test', '{"full_name":"Ana Ruiz"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'jefe@constructora.test', '{"full_name":"Jorge Martín"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test', '{}'),
  ('00000000-0000-0000-0000-0000000000e1', 'otro@otro.test', '{}');
update public.profiles set full_name = 'Jorge Martín' where id = '00000000-0000-0000-0000-0000000000d1';
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.projects (id, org_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente');

create function pg_temp.affected(p_sql text) returns int language plpgsql as $f$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $f$;

-- Jefe de obra: borrador, historias y publicación.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
select lives_ok($$insert into public.weekly_updates (project_id, week_start, summary) values
  ('20000000-0000-0000-0000-000000000001', '2026-12-07', 'Esta semana: prueba de presión y placa en dormitorios.')$$, 'el jefe de obra escribe el resumen');
select throws_ok($$insert into public.weekly_updates (project_id, week_start, summary) values
  ('20000000-0000-0000-0000-000000000001', '2026-12-09', 'x')$$, '23514', null, 'la semana empieza en lunes');
select lives_ok($$insert into public.weekly_stories (project_id, week_start, photo_path, caption) values
  ('20000000-0000-0000-0000-000000000001', '2026-12-07', '20000000-0000-0000-0000-000000000001/weekly/a.jpg', 'Placa puesta')$$, 'sube una historia');
select throws_ok($$insert into public.weekly_stories (project_id, week_start, photo_path) values
  ('20000000-0000-0000-0000-000000000001', '2026-12-07', 'otra/weekly/a.jpg')$$, '23514', null, 'la foto tiene que estar en la carpeta de la obra');
select throws_ok($$insert into public.weekly_stories (project_id, week_start, caption) values
  ('20000000-0000-0000-0000-000000000001', '2026-12-07', 'sin foto')$$, '23502', null, 'una historia siempre lleva foto');

-- Propietario: no ve el borrador, sí las historias.
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is((select count(*)::int from public.weekly_updates), 0, 'el propietario no ve el borrador');
select is((select count(*)::int from public.weekly_stories), 1, 'el propietario ve las historias');
select is(pg_temp.affected($$update public.weekly_stories set caption = 'hackeado'$$), 0, 'el propietario no edita historias');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;
update public.weekly_updates set published_at = now();

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;
select is((select count(*)::int from public.weekly_updates), 1, 'publicado, el propietario lo ve');
select is((select body from public.chat_messages where kind = 'sistema' order by created_at desc limit 1),
  'Jorge ha publicado el resumen de la semana del 07/12', 'aviso en el chat');

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1"}', true);
set local role authenticated;
select is((select count(*)::int from public.weekly_stories), 0, 'alguien ajeno no ve nada');

select * from finish();
rollback;
