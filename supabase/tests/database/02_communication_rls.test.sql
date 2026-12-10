-- Tests de RLS: hitos, chat de obra e incidencias con hilo.
begin;
create extension if not exists pgtap;
select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'dir@estudio.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'jefe@constructora.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'cliente1@cliente.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'cliente2@cliente.test');
insert into public.organizations (id, name) values ('10000000-0000-0000-0000-00000000000a', 'Estudio A');
insert into public.organization_members (org_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner');
insert into public.projects (id, org_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'Obra 1'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', 'Obra 2');
insert into public.project_members (project_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'jefe_obra'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', 'cliente'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'director'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000f2', 'cliente');

create function pg_temp.affected(p_sql text) returns int language plpgsql as $f$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $f$;

-- ---------------------------------------------------------------- Jefe de obra
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
set local role authenticated;

select lives_ok($$
  insert into public.milestones (id, project_id, name, start_date, end_date, progress_pct, weight, client_visible) values
    ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Demoliciones', '2026-10-01', '2026-10-20', 100, 1, true),
    ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Instalaciones', '2026-10-15', '2026-12-10', 50, 3, true),
    ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Coordinación gremios', '2026-10-01', '2027-02-01', 0, 1, false)
$$, 'El jefe de obra crea hitos');

select is(public.project_progress('20000000-0000-0000-0000-000000000001'), 50.0::numeric,
  'El avance global pondera cada hito por su peso');

select lives_ok($$
  insert into public.issues (id, project_id, title, priority, created_by) values
    ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Humedad en baño', 'alta', auth.uid()),
    ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Retraso del fontanero', 'media', auth.uid())
$$, 'El jefe de obra abre incidencias');
select results_eq($$ select number from public.issues order by number $$, $$ values (1), (2) $$,
  'Las incidencias se numeran solas por obra');

select lives_ok($$
  insert into public.issue_comments (issue_id, project_id, author_id, body) values
    ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', auth.uid(), 'Nota interna: cambiar de fontanero si no viene el lunes')
$$, 'El equipo comenta en una incidencia interna');

select throws_ok($$
  insert into public.chat_messages (project_id, author_id, kind, issue_id, body)
  values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'incidencia', '40000000-0000-0000-0000-000000000001', 'Mira esto')
$$, '42501', null, 'No se puede mandar al chat una incidencia sin compartir');

update public.issues set client_visible = true where id = '40000000-0000-0000-0000-000000000001';
select lives_ok($$
  insert into public.chat_messages (project_id, author_id, kind, issue_id, body)
  values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'incidencia', '40000000-0000-0000-0000-000000000001', 'Te comparto la incidencia del baño')
$$, 'Una incidencia compartida sí se puede mandar al chat');
select lives_ok($$
  insert into public.chat_messages (project_id, author_id, body) values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'Buenos días, hoy entran los fontaneros')
$$, 'El jefe de obra escribe en el chat');
select throws_ok($$
  insert into public.chat_messages (project_id, author_id, body) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Suplantación')
$$, '42501', null, 'Nadie puede escribir en nombre de otro');

select lives_ok($$
  insert into public.issues (id, project_id, kind, title, created_by, client_visible) values
    ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'decision', 'Azulejo del baño principal', auth.uid(), true);
  insert into public.documents (id, project_id, category, title, client_visible) values
    ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'plano', 'Planta reformada', true),
    ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'contrato', 'Contrato con la constructora (interno)', false);
  insert into public.document_versions (document_id, project_id, version_no, storage_path, file_name, uploaded_by) values
    ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'p/docs/v1.pdf', 'planta_v1.pdf', auth.uid()),
    ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 2, 'p/docs/v2.pdf', 'planta_v2.pdf', auth.uid()),
    ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 1, 'p/docs/c.pdf', 'contrato.pdf', auth.uid());
$$, 'El jefe de obra abre una decisión compartida y sube planos con versiones');
select is((select file_name from public.document_versions v join public.documents d on d.current_version_id = v.id
           where d.id = '50000000-0000-0000-0000-000000000001'), 'planta_v2.pdf', 'La última versión subida pasa a ser la actual');
reset role;

-- ---------------------------------------------------------------- Cliente 1
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
set local role authenticated;

select is((select count(*) from public.milestones)::int, 2, 'El cliente ve solo los hitos visibles');
select is(public.project_progress('20000000-0000-0000-0000-000000000001'), 50.0::numeric,
  'El cliente ve el mismo avance global que el equipo, aunque no vea todos los hitos');
select results_eq($$ select title from public.issues order by number $$, $$ values ('Humedad en baño'), ('Azulejo del baño principal') $$,
  'El cliente ve solo las incidencias compartidas');
select is((select count(*) from public.issue_comments)::int, 0, 'El cliente no ve comentarios de incidencias internas');
select lives_ok($$
  insert into public.issue_comments (issue_id, project_id, author_id, body) values
    ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', auth.uid(), '¿Hay que levantar el alicatado?')
$$, 'El cliente comenta en una incidencia compartida');
select throws_ok($$
  insert into public.issue_comments (issue_id, project_id, author_id, body) values
    ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', auth.uid(), 'Intento')
$$, '42501', null, 'El cliente no puede comentar en una incidencia interna');
select throws_ok($$
  insert into public.issues (project_id, title, created_by) values ('20000000-0000-0000-0000-000000000001', 'X', auth.uid())
$$, '42501', null, 'El cliente no crea incidencias');
select is(pg_temp.affected($$ update public.issues set status = 'cerrada' $$), 0, 'El cliente no cambia el estado de una incidencia');
select is(pg_temp.affected($$ update public.milestones set progress_pct = 100 $$), 0, 'El cliente no edita el avance');
select is((select count(*) from public.chat_messages)::int, 2, 'El cliente lee el chat de su obra');
select lives_ok($$
  insert into public.chat_messages (project_id, author_id, body) values ('20000000-0000-0000-0000-000000000001', auth.uid(), '¡Gracias!')
$$, 'El cliente escribe en el chat de su obra');
select results_eq($$ select title from public.documents $$, $$ values ('Planta reformada') $$,
  'El cliente ve solo los documentos visibles');
select results_eq($$ select file_name from public.document_versions $$, $$ values ('planta_v2.pdf') $$,
  'El cliente ve solo la versión actual del plano');
select lives_ok($$
  insert into public.issue_comments (issue_id, project_id, author_id, body) values
    ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', auth.uid(), 'Prefiero el gris perla')
$$, 'El propietario opina en una decisión de acabados');
select throws_ok($$
  insert into public.documents (project_id, title) values ('20000000-0000-0000-0000-000000000001', 'X')
$$, '42501', null, 'El cliente no sube documentos');
reset role;

-- ---------------------------------------------------------------- Cliente 2 (otra obra)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2"}', true);
set local role authenticated;
select is((select count(*) from public.chat_messages)::int + (select count(*) from public.issues)::int
          + (select count(*) from public.milestones)::int, 0, 'Un cliente no ve nada de otra obra');
select throws_ok($$
  insert into public.chat_messages (project_id, author_id, body) values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'Hola')
$$, '42501', null, 'Un cliente no puede escribir en el chat de otra obra');
reset role;

select * from finish();
rollback;
