-- Gable · datos de prueba (fase a). Contraseña de todos los usuarios demo: GableDemo2026!
-- Dos organizaciones que colaboran, dos obras de ejemplo y un cliente por obra.
-- Los capítulos, partidas, fotos, etc. se añaden en las fases siguientes.

-- Usuarios ------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('GableDemo2026!', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', u.full_name, 'phone_e164', u.phone),
       now(), now(), '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'ana.ruiz@demo.gable.app',        'Ana Ruiz',         '+34600000001'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'jorge.martin@demo.gable.app',    'Jorge Martín',     '+34600000002'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'marta.ibanez@demo.gable.app',    'Marta Ibáñez',     '+34600000003'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'lucia.fernandez@demo.gable.app', 'Lucía Fernández',  '+34600000004'),
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'pablo.santos@demo.gable.app',    'Pablo Santos',     '+34600000005')
) as u(id, email, full_name, phone);

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u where u.email like '%@demo.gable.app';

-- Organizaciones ------------------------------------------------------------
insert into public.organizations (id, name, tax_id, brand_color, address, default_retention_pct, default_vat_pct, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'Estudio Lumbre Arquitectura', 'B00000001', '#1F4E5F',
   'Calle de Fuencarral 120, 28010 Madrid', 5, 10, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000002', 'Construcciones Ribera S.L.', 'B00000002', '#B5562B',
   'Avenida de Europa 14, 28224 Pozuelo de Alarcón', 5, 10, 'a0000000-0000-4000-8000-000000000003');

insert into public.organization_members (org_id, user_id, role, job_title) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'owner', 'Arquitecta, directora de obra'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'owner', 'Gerente'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'member', 'Jefe de obra');

-- Obras ---------------------------------------------------------------------
insert into public.projects (id, org_id, name, code, type, status, address, city, province, lat, lng,
                             start_date, planned_end_date, contract_amount, current_phase,
                             next_milestone, next_milestone_date, retention_pct, vat_pct, created_by) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
   'Reforma vivienda Ponzano 42', 'LUM-2026-014', 'reforma', 'en_curso',
   'Calle de Ponzano 42, 3.º B', 'Madrid', 'Madrid', 40.441200, -3.701900,
   '2026-10-05', '2027-02-26', 82450.00, 'Instalaciones y tabiquería',
   'Alicatado de baños y cocina', '2026-12-22', 5, 10, 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001',
   'Vivienda unifamiliar Las Rozas', 'LUM-2026-009', 'obra_nueva', 'en_curso',
   'Calle Camino de la Abubilla 7', 'Las Rozas de Madrid', 'Madrid', 40.492900, -3.873700,
   '2026-06-01', '2027-09-30', 398700.00, 'Estructura',
   'Forjado de cubierta terminado', '2027-01-29', 5, 10, 'a0000000-0000-4000-8000-000000000001');

insert into public.project_members (project_id, user_id, role, org_id, invited_by) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'director',    'b0000000-0000-4000-8000-000000000001', null),
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'jefe_obra',   'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'cliente',     null,                                   'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'director',    'b0000000-0000-4000-8000-000000000001', null),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'jefe_obra',   'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'colaborador', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000005', 'cliente',     null,                                   'a0000000-0000-4000-8000-000000000001');

insert into public.zones (project_id, name, sort)
select 'c0000000-0000-4000-8000-000000000001'::uuid, z, ord::int
from unnest(array['Entrada y pasillo', 'Salón-comedor', 'Cocina', 'Baño principal', 'Baño de cortesía',
                  'Dormitorio principal', 'Dormitorio 2']) with ordinality as t(z, ord);

insert into public.zones (project_id, name, sort)
select 'c0000000-0000-4000-8000-000000000002'::uuid, z, ord::int
from unnest(array['Cimentación', 'Planta baja', 'Planta primera', 'Cubierta', 'Fachadas',
                  'Parcela y urbanización']) with ordinality as t(z, ord);

-- ---------------------------------------------------------------------------
-- Comunicación: fases, hilos (incidencias y decisiones) y chat de ejemplo.
-- ---------------------------------------------------------------------------
insert into public.milestones (project_id, sort, name, start_date, end_date, progress_pct, weight) values
  ('c0000000-0000-4000-8000-000000000001', 0, 'Demoliciones y desescombro', '2026-10-05', '2026-10-23', 100, 8),
  ('c0000000-0000-4000-8000-000000000001', 1, 'Instalaciones de fontanería y electricidad', '2026-10-19', '2026-12-11', 85, 20),
  ('c0000000-0000-4000-8000-000000000001', 2, 'Tabiquería y falsos techos', '2026-11-09', '2026-12-18', 60, 15),
  ('c0000000-0000-4000-8000-000000000001', 3, 'Alicatado de baños y cocina', '2026-12-14', '2027-01-15', 0, 15),
  ('c0000000-0000-4000-8000-000000000001', 4, 'Carpintería interior y cocina', '2027-01-11', '2027-02-05', 0, 20),
  ('c0000000-0000-4000-8000-000000000001', 5, 'Pintura, limpieza y entrega', '2027-02-01', '2027-02-26', 0, 10),
  ('c0000000-0000-4000-8000-000000000002', 0, 'Movimiento de tierras', '2026-06-01', '2026-06-30', 100, 15),
  ('c0000000-0000-4000-8000-000000000002', 1, 'Cimentación y saneamiento', '2026-07-01', '2026-08-14', 100, 40),
  ('c0000000-0000-4000-8000-000000000002', 2, 'Estructura', '2026-08-17', '2027-01-29', 55, 70),
  ('c0000000-0000-4000-8000-000000000002', 3, 'Cubierta', '2027-02-01', '2027-03-15', 0, 30),
  ('c0000000-0000-4000-8000-000000000002', 4, 'Cerramientos y fachada', '2027-03-01', '2027-05-28', 0, 60),
  ('c0000000-0000-4000-8000-000000000002', 5, 'Instalaciones', '2027-04-05', '2027-06-30', 0, 60),
  ('c0000000-0000-4000-8000-000000000002', 6, 'Acabados interiores', '2027-06-01', '2027-09-10', 0, 90),
  ('c0000000-0000-4000-8000-000000000002', 7, 'Urbanización de parcela', '2027-08-02', '2027-09-30', 0, 20);

insert into public.issues (id, project_id, number, kind, title, description, priority, status, client_visible, due_date, created_by) values
  ('e0000000-0000-4000-8000-000000010001', 'c0000000-0000-4000-8000-000000000001', 1, 'decision', 'Azulejo del baño principal',
   'Lucía, te dejo las tres opciones que vimos en el showroom. Necesitamos la elección antes del 16 de diciembre.', 'media', 'en_curso', true, '2026-12-16', 'a0000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000010002', 'c0000000-0000-4000-8000-000000000001', 2, 'incidencia', 'Bajante comunitaria fisurada en la cocina',
   'Al abrir el tabique de la cocina ha aparecido la bajante fisurada. Es de la comunidad.', 'alta', 'en_curso', true, null, 'a0000000-0000-4000-8000-000000000002'),
  ('e0000000-0000-4000-8000-000000010003', 'c0000000-0000-4000-8000-000000000001', 3, 'incidencia', 'Replanteo de enchufes en dormitorio 2',
   'El mueble a medida tapa dos enchufes. Interno hasta cerrar con el carpintero.', 'media', 'abierta', false, null, 'a0000000-0000-4000-8000-000000000002'),
  ('e0000000-0000-4000-8000-000000020001', 'c0000000-0000-4000-8000-000000000002', 1, 'decision', 'Teja de cubierta: cerámica mixta o plana',
   'Pablo, para pedir la teja necesitamos decidir el modelo.', 'media', 'abierta', true, '2027-01-10', 'a0000000-0000-4000-8000-000000000001');

-- Cada tema en su estancia (el propietario los ve agrupados así).
update public.issues i set zone_id = z.id
from (values ('e0000000-0000-4000-8000-000000010001'::uuid, 'Baño principal'),
             ('e0000000-0000-4000-8000-000000010002'::uuid, 'Cocina'),
             ('e0000000-0000-4000-8000-000000010003'::uuid, 'Dormitorio 2'),
             ('e0000000-0000-4000-8000-000000020001'::uuid, 'Cubierta')) as v(issue_id, zone_name)
join public.zones z on z.name = v.zone_name
where i.id = v.issue_id and z.project_id = i.project_id;

insert into public.issue_comments (issue_id, project_id, author_id, body) values
  ('e0000000-0000-4000-8000-000000010001', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'Me gusta la B, pero ¿cómo quedará con el mueble de roble?'),
  ('e0000000-0000-4000-8000-000000010001', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Si confirmáis la B antes del miércoles, el alicatador entra el lunes 14.');

insert into public.chat_messages (project_id, author_id, kind, body, issue_id) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'texto', 'Rozas de electricidad del salón terminadas. Mañana pasamos el cableado.', null),
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'texto', '¿Se podría añadir un enchufe junto al sofá?', null),
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'incidencia', 'Lucía, te dejo la decisión del azulejo.', 'e0000000-0000-4000-8000-000000010001'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'incidencia', 'Pablo, necesitamos que elijas la teja.', 'e0000000-0000-4000-8000-000000020001');

-- Pagos del propietario (base imponible; el total con IVA lo calcula la base de datos).
insert into public.client_payments (project_id, sort, concept, amount, vat_pct, due_date, paid_at, invoice_number) values
  ('c0000000-0000-4000-8000-000000000001', 0, 'Firma del contrato (20 %)', 16490.00, 10, '2026-10-01', '2026-10-01', 'F-2026-031'),
  ('c0000000-0000-4000-8000-000000000001', 1, 'Fin de demoliciones (15 %)', 12367.50, 10, '2026-10-26', '2026-10-28', 'F-2026-047'),
  ('c0000000-0000-4000-8000-000000000001', 2, 'Fin de instalaciones (20 %)', 16490.00, 10, '2026-12-15', null, null),
  ('c0000000-0000-4000-8000-000000000001', 3, 'Fin de alicatados (20 %)', 16490.00, 10, '2027-01-20', null, null),
  ('c0000000-0000-4000-8000-000000000001', 4, 'Carpintería y cocina (15 %)', 12367.50, 10, '2027-02-10', null, null),
  ('c0000000-0000-4000-8000-000000000001', 5, 'Entrega de llaves (10 %)', 8245.00, 10, '2027-03-05', null, null),
  ('c0000000-0000-4000-8000-000000000002', 0, 'Firma del contrato (10 %)', 39870.00, 10, '2026-05-25', '2026-05-25', 'F-2026-018'),
  ('c0000000-0000-4000-8000-000000000002', 1, 'Fin de cimentación (15 %)', 59805.00, 10, '2026-08-20', '2026-08-22', 'F-2026-039'),
  ('c0000000-0000-4000-8000-000000000002', 2, 'Fin de estructura (20 %)', 79740.00, 10, '2027-02-05', null, null),
  ('c0000000-0000-4000-8000-000000000002', 3, 'Cubierta terminada (15 %)', 59805.00, 10, '2027-03-20', null, null),
  ('c0000000-0000-4000-8000-000000000002', 4, 'Cerramientos (15 %)', 59805.00, 10, '2027-06-05', null, null),
  ('c0000000-0000-4000-8000-000000000002', 5, 'Acabados (15 %)', 59805.00, 10, '2027-09-15', null, null),
  ('c0000000-0000-4000-8000-000000000002', 6, 'Entrega de llaves (10 %)', 39870.00, 10, '2027-10-05', null, null);
