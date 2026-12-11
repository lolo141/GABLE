// Cliente de Supabase simulado en memoria para la demo publicada como página (sin red).
// Implementa solo lo que usa la app y reproduce las reglas de RLS de la migración
// de forma simplificada. Los datos son los del seed y se pierden al recargar.
import type { Session } from '@supabase/supabase-js'
import * as art from './assets'
import type { BudgetTree } from '../lib/bc3'
import { SAMPLE_TREE } from './sampleBudget'

type Row = Record<string, unknown>
const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()
const PASSWORD = 'GableDemo2026!'

const ANA = 'a0000000-0000-4000-8000-000000000001'
const JORGE = 'a0000000-0000-4000-8000-000000000002'
const MARTA = 'a0000000-0000-4000-8000-000000000003'
const LUCIA = 'a0000000-0000-4000-8000-000000000004'
const PABLO = 'a0000000-0000-4000-8000-000000000005'
const ESTUDIO = 'b0000000-0000-4000-8000-000000000001'
const RIBERA = 'b0000000-0000-4000-8000-000000000002'
const P1 = 'c0000000-0000-4000-8000-000000000001'
const P2 = 'c0000000-0000-4000-8000-000000000002'

const db: Record<string, Row[]> = {
  profiles: [
    { id: ANA, full_name: 'Ana Ruiz', email: 'ana.ruiz@demo.gable.app', phone_e164: '+34600000001' },
    { id: JORGE, full_name: 'Jorge Martín', email: 'jorge.martin@demo.gable.app', phone_e164: '+34600000002' },
    { id: MARTA, full_name: 'Marta Ibáñez', email: 'marta.ibanez@demo.gable.app', phone_e164: '+34600000003' },
    { id: LUCIA, full_name: 'Lucía Fernández', email: 'lucia.fernandez@demo.gable.app', phone_e164: '+34600000004', whatsapp_opt_in_at: '2026-10-01T10:00:00Z' },
    { id: PABLO, full_name: 'Pablo Santos', email: 'pablo.santos@demo.gable.app', phone_e164: '+34600000005' },
  ],
  organizations: [
    { id: ESTUDIO, name: 'Estudio Lumbre Arquitectura', tax_id: 'B00000001', brand_color: null, accent_color: null, settings: {}, default_retention_pct: '5.00', default_vat_pct: '10.00' },
    { id: RIBERA, name: 'Construcciones Ribera S.L.', tax_id: 'B00000002', brand_color: null, accent_color: null, settings: {}, default_retention_pct: '5.00', default_vat_pct: '10.00' },
  ],
  organization_members: [
    { org_id: ESTUDIO, user_id: ANA, role: 'owner', job_title: 'Arquitecta, directora de reforma' },
    { org_id: RIBERA, user_id: MARTA, role: 'owner', job_title: 'Gerente' },
    { org_id: RIBERA, user_id: JORGE, role: 'member', job_title: 'Jefe de reforma' },
  ],
  projects: [
    { id: P1, org_id: ESTUDIO, name: 'Reforma vivienda Ponzano 42', code: 'LUM-2026-014', type: 'reforma', status: 'en_curso',
      address: 'Calle de Ponzano 42, 3.º B', city: 'Madrid', province: 'Madrid', start_date: '2026-10-05', planned_end_date: '2027-02-26',
      contract_amount: '82450.00', current_phase: 'Instalaciones y tabiquería', next_milestone: 'Alicatado de baños y cocina',
      next_milestone_date: '2026-12-22', retention_pct: '5.00', vat_pct: '10.00', created_at: '2026-10-01T09:00:00Z', deleted_at: null },
    { id: P2, org_id: ESTUDIO, name: 'Vivienda unifamiliar Las Rozas', code: 'LUM-2026-009', type: 'obra_nueva', status: 'en_curso',
      address: 'Calle Camino de la Abubilla 7', city: 'Las Rozas de Madrid', province: 'Madrid', start_date: '2026-06-01', planned_end_date: '2027-09-30',
      contract_amount: '398700.00', current_phase: 'Estructura', next_milestone: 'Forjado de cubierta terminado',
      next_milestone_date: '2027-01-29', retention_pct: '5.00', vat_pct: '10.00', created_at: '2026-05-20T09:00:00Z', deleted_at: null },
  ],
  project_members: [
    { project_id: P1, user_id: ANA, role: 'director', org_id: ESTUDIO },
    { project_id: P1, user_id: JORGE, role: 'jefe_obra', org_id: RIBERA },
    { project_id: P1, user_id: LUCIA, role: 'cliente', org_id: null },
    { project_id: P2, user_id: ANA, role: 'director', org_id: ESTUDIO },
    { project_id: P2, user_id: JORGE, role: 'jefe_obra', org_id: RIBERA },
    { project_id: P2, user_id: MARTA, role: 'colaborador', org_id: RIBERA },
    { project_id: P2, user_id: PABLO, role: 'cliente', org_id: null },
  ],
  project_invitations: [],
  ...commsSeed(),
  budgets: [], budget_chapters: [], budget_items: [],
  ...weeklySeed(),
}

// ---------------------------------------------------------------------------
// Datos de comunicación de ejemplo: fases, hilos, chat y planos
// ---------------------------------------------------------------------------
/** Fecha y hora relativa a hoy para que el chat de la demo siempre parezca reciente. */
function ago(days: number, hh: number, mm = 0) {
  const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hh, mm, 0, 0); return d.toISOString()
}
/** Día de la semana actual (0 = lunes) a una hora dada, con desplazamiento de semanas. */
function weekDay(day: number, hh: number, mm = 0, weekOffset = 0) {
  const d = new Date(); d.setHours(hh, mm, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + day + weekOffset * 7); return d.toISOString()
}
function mondayOf(weekOffset = 0) { return new Date(weekDay(0, 12, 0, weekOffset)).toLocaleDateString('sv-SE') }
function weeklySeed(): Record<string, Row[]> {
  const upd = (weekOffset: number, summary: string) => ({ id: uuid(), project_id: P1, week_start: mondayOf(weekOffset), summary, created_by: JORGE,
    published_at: weekDay(-1, 20, 30, weekOffset), created_at: weekDay(-1, 20, 10, weekOffset), updated_at: weekDay(-1, 20, 30, weekOffset) })
  const story = (weekOffset: number, day: number, hh: number, photo_path: string, caption: string | null) =>
    ({ id: uuid(), project_id: P1, week_start: mondayOf(weekOffset), photo_path, caption, created_by: JORGE, created_at: weekDay(day, hh, 15, weekOffset), deleted_at: null })
  const nowTs = Date.now()
  return {
    weekly_updates: [
      upd(-1, 'Rozas y cableado del salón y los dormitorios\nCambio del tramo roto de bajante comunitaria\nEl viernes cerramos la primera cara de los tabiques'),
      upd(0, 'Cerramos la fontanería: el jueves, prueba de presión del agua\nSeguimos con la placa de yeso en los dormitorios\nEl lunes 14 empieza el alicatador en el baño principal\nNecesito que elijas el azulejo del baño antes del miércoles 16'),
    ],
    weekly_stories: [
      story(-1, 1, 10, 'seed/conduits.svg', 'Rozas del salón listas para el cableado'),
      story(-1, 3, 17, 'seed/pipe.svg', 'Así estaba la bajante antes de cambiarla'),
      story(0, 0, 9, 'seed/conduits.svg', 'Últimos tramos de fontanería antes de la prueba'),
      story(0, 1, 16, 'seed/newpipe.svg', 'Bajante nueva, probada y sin fugas'),
      story(0, 3, 12, 'seed/drywall.svg', 'Dormitorio 2: media pared con placa'),
    ].filter((r) => new Date(r.created_at as string).getTime() <= nowTs),
  }
}

function commsSeed(): Record<string, Row[]> {
  const ms = (project_id: string, sort: number, name: string, start_date: string, end_date: string, progress_pct: number, weight: number, client_visible = true) =>
    ({ id: `d0000000-0000-4000-8000-0000000${project_id.slice(-1)}${String(sort).padStart(4, '0')}`, project_id, sort, name, start_date, end_date, progress_pct: progress_pct.toFixed(2), weight: weight.toFixed(2), client_visible, description: null, deleted_at: null })
  const milestones = [
    ms(P1, 0, 'Demoliciones y desescombro', '2026-10-05', '2026-10-23', 100, 8),
    ms(P1, 1, 'Instalaciones de fontanería y electricidad', '2026-10-19', '2026-12-11', 85, 20),
    ms(P1, 2, 'Tabiquería y falsos techos', '2026-11-09', '2026-12-18', 60, 15),
    ms(P1, 3, 'Alicatado de baños y cocina', '2026-12-14', '2027-01-15', 0, 15),
    ms(P1, 4, 'Carpintería interior y cocina', '2027-01-11', '2027-02-05', 0, 20),
    ms(P1, 5, 'Pintura, limpieza y entrega', '2027-02-01', '2027-02-26', 0, 10),
    ms(P2, 0, 'Movimiento de tierras', '2026-06-01', '2026-06-30', 100, 15),
    ms(P2, 1, 'Cimentación y saneamiento', '2026-07-01', '2026-08-14', 100, 40),
    ms(P2, 2, 'Estructura', '2026-08-17', '2027-01-29', 55, 70),
    ms(P2, 3, 'Cubierta', '2027-02-01', '2027-03-15', 0, 30),
    ms(P2, 4, 'Cerramientos y fachada', '2027-03-01', '2027-05-28', 0, 60),
    ms(P2, 5, 'Instalaciones', '2027-04-05', '2027-06-30', 0, 60),
    ms(P2, 6, 'Acabados interiores', '2027-06-01', '2027-09-10', 0, 90),
    ms(P2, 7, 'Urbanización de parcela', '2027-08-02', '2027-09-30', 0, 20),
  ]
  const Z = (p: string, n: number) => `f0000000-0000-4000-8000-0000000${p.slice(-1)}${String(n).padStart(4, '0')}`
  const zones = [
    ...['Entrada y pasillo', 'Salón-comedor', 'Cocina', 'Baño principal', 'Baño de cortesía', 'Dormitorio principal', 'Dormitorio 2']
      .map((name, i) => ({ id: Z(P1, i + 1), project_id: P1, name, sort: i + 1, deleted_at: null })),
    // Trámites: se agrupan como una «estancia» especial al final.
    { id: Z(P1, 20), project_id: P1, name: 'Permisos y licencias', sort: 1001, deleted_at: null },
    { id: Z(P1, 21), project_id: P1, name: 'Certificado energético', sort: 1002, deleted_at: null },
    ...['Cimentación', 'Planta baja', 'Planta primera', 'Cubierta', 'Fachadas', 'Parcela y urbanización']
      .map((name, i) => ({ id: Z(P2, i + 1), project_id: P2, name, sort: i + 1, deleted_at: null })),
  ]
  const I = (n: number, p: string) => `e0000000-0000-4000-8000-0000000${p.slice(-1)}${String(n).padStart(4, '0')}`
  const issue = (project_id: string, number: number, r: Row) => ({
    id: I(number, project_id), project_id, number, priority: 'media', status: 'abierta', assignee_id: null, due_date: null, milestone_id: null,
    photo_path: null, zone_id: null, client_visible: false, description: null, deleted_at: null, created_at: ago(3, 9), updated_at: ago(0, 9), ...r,
  })
  const issues = [
    issue(P1, 1, { zone_id: Z(P1, 4), kind: 'decision', title: 'Azulejo del baño principal', client_visible: true, status: 'en_curso', created_by: ANA, due_date: '2026-12-16',
      photo_path: 'seed/tiles.svg', milestone_id: milestones[3].id, created_at: ago(2, 10, 5), updated_at: ago(0, 9, 40),
      description: 'Lucía, te dejo las tres opciones que vimos en el showroom. Necesitamos la elección antes del 16 de diciembre para que el pedido llegue cuando entra el alicatador.' }),
    issue(P1, 2, { zone_id: Z(P1, 2), kind: 'decision', title: 'Color de pintura del salón', client_visible: true, status: 'resuelta', resolved_at: ago(6, 18), created_by: ANA, photo_path: 'seed/paint.svg',
      created_at: ago(9, 12), updated_at: ago(6, 18), description: 'Hemos dado tres pruebas de color en la pared del salón. Míralas con luz de tarde si puedes.' }),
    issue(P1, 3, { zone_id: Z(P1, 3), kind: 'incidencia', title: 'Bajante comunitaria fisurada en la cocina', client_visible: true, status: 'en_curso', priority: 'alta', created_by: JORGE,
      photo_path: 'seed/pipe.svg', created_at: ago(4, 11, 20), updated_at: ago(1, 17),
      description: 'Al abrir el tabique de la cocina ha aparecido la bajante de fundición fisurada. Es de la comunidad: hay que avisar al administrador antes de cambiar el tramo.' }),
    issue(P1, 4, { zone_id: Z(P1, 7), kind: 'incidencia', title: 'Replanteo de enchufes en dormitorio 2', status: 'abierta', created_by: JORGE, created_at: ago(1, 8, 30), updated_at: ago(1, 8, 30),
      description: 'El mueble a medida tapa dos enchufes del plano. Propongo subirlos a 1,10 m. Interno hasta cerrar con el carpintero.' }),
    issue(P1, 5, { zone_id: Z(P1, 4), kind: 'decision', title: 'Grifería del baño: negro mate o cromo', client_visible: true, status: 'abierta', created_by: ANA, due_date: '2026-12-22',
      created_at: ago(0, 11), updated_at: ago(0, 11), description: 'Las dos son de la misma serie y mismo precio. El negro mate marca menos la cal; el cromo combina con los tiradores que elegiste.' }),
    issue(P1, 6, { kind: 'decision', title: 'Rodapié: lacado blanco o de roble', client_visible: true, status: 'abierta', created_by: JORGE, due_date: '2027-01-08',
      created_at: ago(0, 11, 30), updated_at: ago(0, 11, 30), description: 'El carpintero necesita saberlo antes de pedir la madera. Hay muestras en la reforma.' }),
    issue(P2, 1, { zone_id: Z(P2, 4), kind: 'decision', title: 'Teja de cubierta: cerámica mixta o plana', client_visible: true, status: 'abierta', created_by: ANA, photo_path: 'seed/roof.svg',
      due_date: '2027-01-10', created_at: ago(1, 13), updated_at: ago(1, 13), description: 'Pablo, para pedir la teja necesitamos decidir el modelo. La B encarece la cubierta unos 3.200 € (sin IVA).' }),
    issue(P2, 2, { zone_id: Z(P2, 2), kind: 'incidencia', title: 'Retraso en el suministro de acero', status: 'en_curso', priority: 'alta', created_by: JORGE, created_at: ago(5, 9), updated_at: ago(2, 9),
      description: 'El proveedor retrasa una semana las armaduras del forjado de cubierta. Estudiando alternativa.' }),
    issue(P1, 7, { zone_id: Z(P1, 3), kind: 'decision', title: 'Encimera de la cocina: porcelánico o cuarzo', client_visible: true, status: 'abierta', created_by: ANA, due_date: '2027-01-12',
      created_at: ago(0, 9, 40), updated_at: ago(0, 9, 40), description: 'Lucía, el porcelánico aguanta mejor el calor; el cuarzo tiene más acabados. La diferencia es de unos 450 €.' }),
    issue(P1, 9, { zone_id: Z(P1, 5), kind: 'incidencia', title: 'Humedad en el techo del baño de cortesía', client_visible: true, status: 'resuelta', created_by: JORGE,
      created_at: ago(12, 10), updated_at: ago(9, 17), resolved_at: ago(9, 17), description: 'Venía de una junta del vecino de arriba. Reparada por su seguro y techo saneado.' }),
    issue(P1, 10, { zone_id: Z(P1, 3), kind: 'decision', title: 'Campana extractora: integrada o de techo', client_visible: true, status: 'resuelta', created_by: ANA,
      created_at: ago(20, 11), updated_at: ago(15, 12), resolved_at: ago(15, 12), description: 'Lucía eligió la campana de techo para dejar la isla despejada.' }),
    issue(P1, 8, { zone_id: Z(P1, 6), kind: 'decision', title: 'Armario empotrado: puertas correderas o abatibles', client_visible: true, status: 'abierta', created_by: ANA, due_date: '2027-01-20',
      created_at: ago(1, 17), updated_at: ago(1, 17), description: 'Con correderas ganas paso junto a la cama; las abatibles dejan ver todo el interior de una vez.' }),
    issue(P1, 11, { zone_id: Z(P1, 20), kind: 'decision', title: 'Licencia de reforma: firmar la declaración responsable', client_visible: true, status: 'abierta', created_by: JORGE, due_date: '2026-12-18',
      created_at: ago(0, 11), updated_at: ago(0, 11), description: 'Lucía, el ayuntamiento pide tu firma en la declaración responsable para la ampliación del baño. Te la dejo adjunta.' }),
    issue(P1, 12, { zone_id: Z(P1, 21), kind: 'decision', title: 'Certificado energético: elegir día para la visita del técnico', client_visible: true, status: 'abierta', created_by: JORGE, due_date: '2027-02-20',
      created_at: ago(0, 12), updated_at: ago(0, 12), description: 'Al terminar la reforma hay que sacar el certificado nuevo. El técnico puede venir el 18 o el 19 de febrero.' }),
  ]
  const c = (iss: Row, author_id: string, body: string | null, at: string, photo_path: string | null = null) =>
    ({ id: uuid(), issue_id: iss.id, project_id: iss.project_id, author_id, body, photo_path, created_at: at })
  const issue_comments = [
    c(issues[0], LUCIA, 'Me gusta mucho la B, pero no sé cómo quedará con el mueble de roble que elegimos.', ago(1, 20, 15)),
    c(issues[0], ANA, 'Te he preparado una imagen con el zellige blanco y el mueble de roble. Creo que funciona muy bien: la pieza tiene brillo irregular y calienta mucho con la madera.', ago(0, 9, 10), 'seed/render.svg'),
    c(issues[0], JORGE, 'Si confirmáis la B antes del miércoles, el alicatador entra el lunes 14 como estaba previsto.', ago(0, 9, 40)),
    c(issues[1], LUCIA, 'Me quedo con el gris piedra, con la luz de tarde es el que mejor queda.', ago(7, 19, 30)),
    c(issues[1], ANA, 'Perfecto, gris piedra en salón y pasillo. Lo dejo como acordado.', ago(6, 18)),
    c(issues[2], ANA, 'Hablo hoy con el administrador de la finca para que autorice el cambio del tramo.', ago(4, 12)),
    c(issues[2], LUCIA, '¿Esto va a retrasar la cocina?', ago(3, 21, 5)),
    c(issues[2], JORGE, 'No debería. El administrador ya ha dado el visto bueno; el fontanero cambia el tramo el martes y seguimos con el tabique el miércoles.', ago(1, 17)),
    c(issues[3], ANA, 'De acuerdo con subirlos. Lo reflejo en la nueva versión del plano.', ago(0, 8, 50)),
    c(issues[6], PABLO, '¿Podemos ver una muestra física de la B?', ago(0, 10, 30)),
  ]
  const chat = (project_id: string, author_id: string, at: string, r: Row) =>
    ({ id: uuid(), project_id, author_id, kind: 'texto', body: null, photo_path: null, link_url: null, milestone_id: null, issue_id: null, channel: 'app', created_at: at, deleted_at: null, ...r })
  const chat_messages = [
    chat(P1, JORGE, ago(1, 16, 40), { kind: 'foto', photo_path: 'seed/newpipe.svg', body: 'Bajante cambiada y probada. Mañana cerramos el tabique de la cocina.' }),
    chat(P1, JORGE, ago(0, 12, 5), { kind: 'foto', photo_path: 'seed/drywall.svg', body: 'Dormitorio 2: media pared ya con placa. El enchufe junto al sofá ya está metido.' }),
    chat(P1, JORGE, ago(2, 13, 2), { kind: 'foto', photo_path: 'seed/conduits.svg', body: 'Así quedan las rozas de electricidad del salón. Mañana pasamos el cableado.' }),
    chat(P1, LUCIA, ago(4, 19, 40), { body: '¡Qué bien! ¿Se podría añadir un enchufe junto al sofá, en la pared de la ventana?' }),
    chat(P1, ANA, ago(4, 20, 3), { body: 'Sí, lo apunto en el plano. Jorge, ¿lo podéis meter antes de cerrar el tabique?' }),
    chat(P1, JORGE, ago(4, 20, 6), { body: 'Sin problema, mañana a primera hora 👍' }),
    chat(P1, JORGE, ago(4, 11, 25), { kind: 'incidencia', issue_id: issues[2].id, body: 'Os aviso de esto que ha aparecido en la cocina. Lo seguimos en el hilo.' }),
    chat(P1, ANA, ago(2, 10, 8), { kind: 'incidencia', issue_id: issues[0].id, body: 'Lucía, te dejo la decisión del azulejo. Ahí puedes comentar y subir fotos.' }),
    chat(P1, ANA, ago(2, 10, 9), { kind: 'enlace', link_url: 'https://www.ejemplo-ceramicas.es/zellige-blanco', body: 'Ficha del zellige blanco con medidas y acabados: https://www.ejemplo-ceramicas.es/zellige-blanco' }),
    chat(P1, LUCIA, ago(1, 20, 20), { body: 'Gracias, lo comento en el hilo 🙂' }),
    chat(P1, JORGE, ago(0, 8, 15), { kind: 'hito', milestone_id: milestones[1].id, body: 'Instalaciones casi terminadas: falta la prueba de presión del agua el jueves.' }),
    chat(P1, LUCIA, ago(0, 8, 32), { body: 'Genial. El viernes por la tarde me paso por la reforma, ¿os viene bien?' }),
    chat(P2, JORGE, ago(3, 12), { kind: 'foto', photo_path: 'seed/structure.svg', body: 'Encofrado del forjado de planta primera listo. Hormigonamos el jueves si no llueve.' }),
    chat(P2, PABLO, ago(3, 18, 30), { body: '¡Impresionante! ¿Puedo ir a verlo el sábado?' }),
    chat(P2, ANA, ago(1, 13, 5), { kind: 'incidencia', issue_id: issues[6].id, body: 'Pablo, necesitamos que elijas la teja.' }),
  ]
  const doc = (project_id: string, n: number, category: string, title: string, client_visible: boolean, at: string) =>
    ({ id: `f0000000-0000-4000-8000-0000000${project_id.slice(-1)}${String(n).padStart(4, '0')}`, project_id, category, title, client_visible, current_version_id: null as string | null, created_by: ANA, created_at: at, updated_at: at, deleted_at: null })
  const documents = [
    doc(P1, 1, 'plano', 'Planta reformada', true, ago(0, 9)),
    doc(P1, 2, 'plano', 'Instalación eléctrica', true, ago(12, 10)),
    doc(P1, 3, 'plan_obra', 'Plan de reforma por fases', true, ago(60, 10)),
    doc(P1, 4, 'licencia', 'Declaración responsable de reformas', true, ago(70, 10)),
    doc(P1, 5, 'otro', 'Mediciones internas de partidas', false, ago(40, 10)),
    doc(P2, 1, 'plano', 'Planta baja', true, ago(150, 10)),
  ]
  const ver = (d: Row, version_no: number, storage_path: string, file_name: string, at: string, notes: string | null = null, size_bytes = 284000) =>
    ({ id: uuid(), document_id: d.id, project_id: d.project_id, version_no, storage_path, file_name, mime_type: 'image/svg+xml', size_bytes, notes, uploaded_by: ANA, created_at: at })
  const document_versions = [
    ver(documents[0], 1, 'seed/plan-v1.svg', 'planta-reformada-v1.pdf', ago(45, 10)),
    ver(documents[0], 2, 'seed/plan-v2.svg', 'planta-reformada-v2.pdf', ago(0, 9), 'Añade la isla de cocina y el enchufe junto al sofá'),
    ver(documents[1], 1, 'seed/plan-elec.svg', 'electricidad.pdf', ago(12, 10)),
    ver(documents[2], 1, 'seed/gantt.svg', 'plan-de-obra.pdf', ago(60, 10)),
    ver(documents[3], 1, 'seed/licence.svg', 'declaracion-responsable.pdf', ago(70, 10), null, 812000),
    ver(documents[4], 1, 'seed/licence.svg', 'mediciones.pdf', ago(40, 10)),
    ver(documents[5], 1, 'seed/plan-v1.svg', 'planta-baja.pdf', ago(150, 10)),
  ]
  for (const d of documents) d.current_version_id = (document_versions.filter((v) => v.document_id === d.id).sort((a, b) => b.version_no - a.version_no)[0]?.id) ?? null
  const pay = (project_id: string, sort: number, concept: string, amount: number, due_date: string, paid_at: string | null = null, invoice_number: string | null = null) =>
    withTotal({ id: uuid(), project_id, sort, concept, amount: amount.toFixed(2), vat_pct: '10.00', due_date, paid_at, invoice_number,
      invoice_path: invoice_number ? `seed/invoice-${invoice_number}.svg` : null, milestone_id: null, client_visible: true, deleted_at: null })
  const factura = (project_id: string, supplier: string, concept: string, total: number, created_by: string, created_at: string, file: string, extra: Row = {}) =>
    withTotal({ id: uuid(), project_id, sort: 0, kind: 'factura', supplier, concept, amount: total.toFixed(2), vat_pct: '0.00', due_date: null, paid_at: null, invoice_number: null,
      invoice_path: file, milestone_id: null, client_visible: true, deleted_at: null, created_by, created_at, paid_reported_at: null, paid_reported_by: null, paid_reported_note: null, paid_proof_path: null, ...extra })
  const client_payments = [
    factura(P1, 'Obramat', 'Material de fontanería para los baños', 245.3, JORGE, ago(0, 9, 15), 'seed/ticket-obramat.svg', { due_date: ago(-7, 12).slice(0, 10) }),
    factura(P1, 'Fontanería Hnos. Ruiz', 'Cambio del tramo de bajante comunitaria', 680, JORGE, ago(3, 17), 'seed/invoice-ruiz.svg',
      { paid_reported_at: ago(1, 20, 10), paid_reported_by: LUCIA, paid_reported_note: 'Bizum al fontanero' }),
    factura(P1, 'Electricidad Sanz', 'Mecanismos y cajas de registro', 312.4, JORGE, ago(12, 10), 'seed/invoice-sanz.svg', { paid_at: ago(8, 12).slice(0, 10), paid_reported_at: ago(9, 19), paid_reported_by: LUCIA }),
    pay(P1, 0, 'Firma del contrato (20 %)', 16490, '2026-10-01', '2026-10-01', 'F-2026-031'),
    pay(P1, 1, 'Fin de demoliciones (15 %)', 12367.5, '2026-10-26', '2026-10-28', 'F-2026-047'),
    pay(P1, 2, 'Fin de instalaciones (20 %)', 16490, '2026-12-15'),
    pay(P1, 3, 'Fin de alicatados (20 %)', 16490, '2027-01-20'),
    pay(P1, 4, 'Carpintería y cocina (15 %)', 12367.5, '2027-02-10'),
    pay(P1, 5, 'Entrega de llaves (10 %)', 8245, '2027-03-05'),
    pay(P2, 0, 'Firma del contrato (10 %)', 39870, '2026-05-25', '2026-05-25', 'F-2026-018'),
    pay(P2, 1, 'Fin de cimentación (15 %)', 59805, '2026-08-20', '2026-08-22', 'F-2026-039'),
    pay(P2, 2, 'Fin de estructura (20 %)', 79740, '2027-02-05'),
    pay(P2, 3, 'Cubierta terminada (15 %)', 59805, '2027-03-20'),
    pay(P2, 4, 'Cerramientos (15 %)', 59805, '2027-06-05'),
    pay(P2, 5, 'Acabados (15 %)', 59805, '2027-09-15'),
    pay(P2, 6, 'Entrega de llaves (10 %)', 39870, '2027-10-05'),
  ]
  // Hitos de cada fase (los marcados coinciden con el avance de la fase).
  const T: Record<string, [string[], number]> = {
    'Demoliciones y desescombro': [['Protección de zonas comunes', 'Demolición de tabiques', 'Picado de alicatados y suelos', 'Retirada de escombros'], 4],
    'Instalaciones de fontanería y electricidad': [['Replanteo de puntos con el propietario', 'Rozas', 'Tuberías de agua y desagües', 'Cableado eléctrico', 'Cambio del tramo de bajante', 'Prueba de presión', 'Boletín eléctrico'], 6],
    'Tabiquería y falsos techos': [['Replanteo de tabiques', 'Placas de yeso', 'Falsos techos', 'Tapado de rozas', 'Cintas y masillas'], 3],
    'Alicatado de baños y cocina': [['Impermeabilización de duchas', 'Alicatado baño principal', 'Alicatado baño 2', 'Frente de cocina'], 0],
    'Carpintería interior y cocina': [['Premarcos', 'Puertas de paso', 'Muebles de cocina', 'Encimera'], 0],
    'Pintura, limpieza y entrega': [['Lijado y emplastecido', 'Pintura', 'Limpieza final', 'Entrega de llaves'], 0],
    'Estructura': [['Pilares planta baja', 'Forjado planta baja', 'Muros de sótano', 'Pilares planta primera', 'Forjado planta primera', 'Escalera', 'Pilares planta segunda', 'Forjado de cubierta', 'Petos', 'Desencofrado', 'Revisión de estructura'], 6],
  }
  const milestone_tasks: Row[] = []
  for (const m of milestones) {
    const def = T[m.name]
    if (!def) continue
    def[0].forEach((name, k) => milestone_tasks.push({
      id: uuid(), milestone_id: m.id, project_id: m.project_id, name, sort: k, weight: '1.00',
      done_at: k < def[1] ? ago(Math.max(0, (def[1] - k) * 3 - 2), 17) : null, done_by: k < def[1] ? JORGE : null,
    }))
    const all = def[0].length
    m.progress_pct = (Math.round(def[1] * 10000 / all) / 100).toFixed(2)
  }
  chat_messages.push(
    chat(P1, null as unknown as string, ago(1, 18, 2), { kind: 'sistema', body: 'Jorge ha completado «Cambio del tramo de bajante» · Instalaciones de fontanería y electricidad al 71 %', milestone_id: milestones[1].id }),
    chat(P1, null as unknown as string, ago(0, 11, 40), { kind: 'sistema', body: 'Jorge ha completado «Prueba de presión» · Instalaciones de fontanería y electricidad al 86 %', milestone_id: milestones[1].id }),
    chat(P1, ANA, ago(0, 9, 5), { kind: 'documento', document_id: 'f0000000-0000-4000-8000-000000010001', body: 'Os subo la nueva versión del plano: isla de cocina y el enchufe junto al sofá.' }),
    chat(P1, ANA, ago(0, 9, 7), { kind: 'archivo', file_path: 'seed/invoice-F-2026-047.svg', file_name: 'Factura F-2026-047.pdf', file_mime: 'image/svg+xml', file_size: 182000, body: 'Lucía, te dejo también la factura del último pago.' }),
  )
  ;(issue_comments as Row[]).push({ id: uuid(), issue_id: issues[2].id, project_id: P1, author_id: ANA, body: 'Presupuesto del fontanero para el tramo nuevo, ya aprobado por la comunidad.', photo_path: null,
    file_path: 'seed/licence.svg', file_name: 'Presupuesto bajante.pdf', file_mime: 'image/svg+xml', file_size: 96000, created_at: ago(3, 10) })
  const dc = (d: Row, author_id: string, body: string, at: string) => ({ id: uuid(), document_id: d.id, project_id: d.project_id, version_no: 2, author_id, body, photo_path: null, file_path: null, file_name: null, file_mime: null, file_size: null, created_at: at, deleted_at: null })
  const document_comments = [
    dc(documents[0], JORGE, 'Subo la versión 2: el tabique del baño se desplaza 20 cm para que quepa el plato de 160.', ago(0, 9, 5)),
    dc(documents[0], LUCIA, '¿Entonces el pasillo queda más estrecho? Me preocupa que no pase bien el sofá.', ago(0, 11, 40)),
    dc(documents[0], JORGE, 'Queda en 1,05 m, el sofá pasa sin problema. Si quieres lo vemos el jueves en reforma.', ago(0, 12, 10)),
  ]
  return { milestones, issues, issue_comments, chat_messages, documents, document_versions, client_payments, milestone_tasks, zones, document_comments }
}

/** Emula los disparadores de milestone_tasks: recalcula la fase y avisa en el chat. */

// ---------------------------------------------------------------------------
// Presupuestos: misma lógica que import_budget / recalc_budget / copy_budget.
// ---------------------------------------------------------------------------
const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2)
function itemAmount(r: Row) { r.amount = money(Number(r.quantity) * Number(r.unit_price)); return r }
function insertTree(budgetId: string, projectId: string, nodes: BudgetTree, parent: string | null) {
  nodes.forEach((n, k) => {
    const id = uuid()
    db.budget_chapters.push({ id, budget_id: budgetId, project_id: projectId, parent_id: parent, code: n.code ?? '', title: n.title || n.code || 'Capítulo', sort: k, total_amount: '0.00' })
    ;(n.items ?? []).forEach((i, j) => db.budget_items.push(itemAmount({
      id: uuid(), budget_id: budgetId, chapter_id: id, project_id: projectId, code: i.code ?? '', unit: i.unit ?? '', short_description: i.short_description || i.code || 'Partida',
      long_description: i.long_description ?? null, quantity: Number(i.quantity ?? 0).toFixed(3), unit_price: Number(i.unit_price ?? 0).toFixed(4), sort: j,
    })))
    insertTree(budgetId, projectId, n.chapters ?? [], id)
  })
}
function recalcBudget(budgetId: unknown) {
  const chapters = db.budget_chapters.filter((c) => c.budget_id === budgetId)
  const sum = (cid: unknown): number => db.budget_items.filter((i) => i.chapter_id === cid).reduce((a, i) => a + Number(i.amount), 0)
    + chapters.filter((c) => c.parent_id === cid).reduce((a, c) => a + sum(c.id), 0)
  for (const c of chapters) c.total_amount = money(sum(c.id))
  const b = db.budgets.find((x) => x.id === budgetId)
  if (!b) return
  b.total_amount = money(db.budget_items.filter((i) => i.budget_id === budgetId).reduce((a, i) => a + Number(i.amount), 0))
  syncContract(b)
}
function syncContract(b: Row) {
  if (!b.is_current || b.deleted_at) return
  const p = db.projects.find((x) => x.id === b.project_id); if (p) p.contract_amount = b.total_amount
}
function newBudget(projectId: string, name: string, source: string, meta: Row, by: string | null, at = now()): Row {
  const version = Math.max(0, ...db.budgets.filter((b) => b.project_id === projectId).map((b) => b.version as number)) + 1
  const b: Row = { id: uuid(), project_id: projectId, name, version, is_current: false, source, bc3_meta: meta, total_amount: '0.00', created_by: by, created_at: at, deleted_at: null }
  db.budgets.push(b); return b
}
function setCurrent(b: Row) {
  for (const x of db.budgets) if (x.project_id === b.project_id) x.is_current = x.id === b.id
  syncContract(b)
}
function seedBudgets() {
  const b = newBudget(P1, 'Proyecto de ejecución', 'bc3', { file_name: 'ponzano42.bc3', program: 'Presto 24', items: 42, chapters: 14 }, ANA, ago(70, 10))
  insertTree(b.id as string, P1, SAMPLE_TREE, null); recalcBudget(b.id); setCurrent(b)
}

function systemChat(projectId: unknown, body: string) {
  db.chat_messages.push({ id: uuid(), project_id: projectId, author_id: null, kind: 'sistema', milestone_id: null, channel: 'app', created_at: now(), deleted_at: null,
    body, photo_path: null, link_url: null, issue_id: null })
  notify('chat_messages')
}
const eurTxt = (n: unknown) => `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
const firstName = (id: unknown, dflt: string) => (db.profiles.find((p) => p.id === id)?.full_name as string | undefined)?.split(' ')[0] || dflt
function weeklyNotice(r: Row) {
  const [y, m, d] = String(r.week_start).split('-'); void y
  systemChat(r.project_id, `${firstName(r.created_by, 'El equipo')} ha publicado el resumen de la semana del ${d}/${m}`)
}
function invoiceNotice(r: Row, before: Row | null) {
  if (r.kind !== 'factura' || !r.client_visible || r.deleted_at) return
  const what = (r.supplier as string) || (r.concept as string)
  if (!before) systemChat(r.project_id, `${firstName(r.created_by, 'El equipo')} ha subido una factura de ${what} · ${eurTxt(r.total)} · pendiente de abonar`)
  else if (r.paid_at && !before.paid_at) systemChat(r.project_id, `Pago confirmado: factura de ${what} · ${eurTxt(r.total)} ✓`)
  else if (r.paid_reported_at && !before.paid_reported_at) systemChat(r.project_id, `${firstName(r.paid_reported_by, 'El propietario')} ha pagado la factura de ${what} · ${eurTxt(r.total)} · falta confirmarlo`)
}

function recalcMilestone(mid: unknown, done?: Row) {
  const ts = db.milestone_tasks.filter((t) => t.milestone_id === mid)
  const w = ts.reduce((a, t) => a + Number(t.weight ?? 1), 0)
  const d = ts.filter((t) => t.done_at).reduce((a, t) => a + Number(t.weight ?? 1), 0)
  const m = db.milestones.find((x) => x.id === mid)
  if (!m) return
  m.progress_pct = (w ? Math.round(d * 10000 / w) / 100 : 0).toFixed(2)
  if (done && m.client_visible) {
    const who = (db.profiles.find((p) => p.id === done.done_by)?.full_name as string | undefined)?.split(' ')[0] || 'El equipo'
    db.chat_messages.push({ id: uuid(), project_id: m.project_id, author_id: null, kind: 'sistema', milestone_id: m.id, channel: 'app', created_at: now(), deleted_at: null,
      body: `${who} ha completado «${done.name}» · ${m.name} al ${Math.round(Number(m.progress_pct))} %`, photo_path: null, link_url: null, issue_id: null })
    notify('chat_messages')
  }
  notify('milestones')
}

/** Total con IVA, como la columna generada de Postgres (en céntimos para no arrastrar decimales). */
function withTotal(r: Row): Row {
  const cents = Math.round(Number(r.amount) * 100), vat = Number(r.vat_pct)
  r.total = (Math.round(cents * (100 + vat) / 100) / 100).toFixed(2)
  return r
}

/** Ficheros "subidos": las rutas del seed apuntan a ilustraciones; las subidas nuevas, a URLs locales. */
const files = new Map<string, string>([
  ['seed/tiles.svg', art.tilesOptions], ['seed/render.svg', art.bathRender], ['seed/paint.svg', art.paintSwatches], ['seed/pipe.svg', art.brokenPipe],
  ['seed/conduits.svg', art.conduits], ['seed/plan-v1.svg', art.planV1], ['seed/plan-v2.svg', art.planV2], ['seed/plan-elec.svg', art.planElectric],
  ['seed/invoice-F-2026-031.svg', art.invoice('F-2026-031', 'Firma del contrato (20 %)', '18.139,00 €')],
  ['seed/invoice-F-2026-047.svg', art.invoice('F-2026-047', 'Fin de demoliciones (15 %)', '13.604,25 €')],
  ['seed/invoice-F-2026-018.svg', art.invoice('F-2026-018', 'Firma del contrato (10 %)', '43.857,00 €')],
  ['seed/invoice-F-2026-039.svg', art.invoice('F-2026-039', 'Fin de cimentación (15 %)', '65.785,50 €')],
  ['seed/ticket-obramat.svg', art.invoice('T-0045821', 'Obramat · Material de fontanería', '245,30 €')],
  ['seed/invoice-ruiz.svg', art.invoice('R-2026-118', 'Fontanería Hnos. Ruiz · Tramo de bajante', '680,00 €')],
  ['seed/invoice-sanz.svg', art.invoice('ES-0931', 'Electricidad Sanz · Mecanismos', '312,40 €')],
  ['seed/drywall.svg', art.drywall], ['seed/newpipe.svg', art.newPipe],
  ['seed/gantt.svg', art.ganttPlan], ['seed/licence.svg', art.licence], ['seed/roof.svg', art.roofTiles], ['seed/structure.svg', art.structure],
])
const storage = {
  from: () => ({
    async upload(path: string, body: Blob) { files.set(path, URL.createObjectURL(body)); return { data: { path }, error: null } },
    async createSignedUrl(path: string) { const u = files.get(path); return u ? { data: { signedUrl: u }, error: null } : { data: null, error: { message: 'No encontrado' } } },
  }),
}

/** "Tiempo real" local: avisa a las pantallas abiertas cuando cambia una tabla. */
const changeListeners = new Set<{ table: string; cb: () => void }>()
function notify(table: string) { for (const l of changeListeners) if (l.table === table) setTimeout(l.cb, 0) }
function channel() {
  const subs: { table: string; cb: () => void }[] = []
  const ch = {
    on(_ev: string, filter: { table: string }, cb: () => void) { subs.push({ table: filter.table, cb }); return ch },
    subscribe() { for (const s of subs) changeListeners.add(s); return ch },
    _subs: subs,
  }
  return ch
}
async function removeChannel(ch: { _subs: { table: string; cb: () => void }[] }) { for (const s of ch._subs) changeListeners.delete(s); return 'ok' }

// ---------------------------------------------------------------------------
// Auth simulada + buzón de emails
// ---------------------------------------------------------------------------
export interface DemoEmail { id: string; to: string; subject: string; userId: string; next: string; at: string }
let mailbox: DemoEmail[] = []
const mailListeners = new Set<() => void>()
export const demoMail = {
  list: () => mailbox,
  subscribe(fn: () => void) { mailListeners.add(fn); return () => { mailListeners.delete(fn) } },
}

let session: Session | null = null
const authListeners = new Set<(event: string, s: Session | null) => void>()
const uid = () => session?.user.id ?? null

function makeSession(userId: string): Session {
  const p = db.profiles.find((x) => x.id === userId)!
  return {
    access_token: 'demo', refresh_token: 'demo', expires_in: 3600, token_type: 'bearer',
    user: { id: userId, email: p.email as string, user_metadata: { ...((p.meta as object) ?? {}) }, app_metadata: {}, aud: 'authenticated', created_at: now() },
  } as unknown as Session
}
function setSession(s: Session | null, event: string) {
  session = s
  for (const l of authListeners) l(event, s)
}

/** Abre un magic link del buzón simulado (equivale a pulsarlo en el email). */
export function openDemoLink(email: DemoEmail) {
  setSession(makeSession(email.userId), 'SIGNED_IN')
  return email.next
}
export function signInAs(userId: string) { setSession(makeSession(userId), 'SIGNED_IN') }
// La demo arranca en la bienvenida, sin sesión: se entra como Jorge (login) o con el panel Demo.
session = null

const auth = {
  async getSession() { return { data: { session }, error: null } },
  onAuthStateChange(cb: (event: string, s: Session | null) => void) {
    authListeners.add(cb)
    return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } }
  },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const p = db.profiles.find((x) => (x.email as string).toLowerCase() === email.trim().toLowerCase())
    if (!p || password !== PASSWORD || !p.has_password && [LUCIA, PABLO].includes(p.id as string)) {
      return { data: { session: null }, error: { message: 'Invalid login credentials', status: 400 } }
    }
    setSession(makeSession(p.id as string), 'SIGNED_IN')
    return { data: { session }, error: null }
  },
  async signInWithOtp({ email, options }: { email: string; options?: { shouldCreateUser?: boolean; emailRedirectTo?: string; data?: Row } }) {
    const addr = email.trim().toLowerCase()
    let p = db.profiles.find((x) => (x.email as string).toLowerCase() === addr)
    if (!p && options?.shouldCreateUser) {
      p = { id: uuid(), full_name: ((options as { data?: Row } | undefined)?.data?.full_name as string) ?? '', email: addr, phone_e164: null }
      db.profiles.push(p)
    }
    if (p) {
      const next = new URL(options?.emailRedirectTo ?? 'http://x/?next=/').searchParams.get('next') ?? '/'
      mailbox = [{ id: uuid(), to: addr, subject: 'Tu enlace para entrar en Gable', userId: p.id as string, next, at: now() }, ...mailbox]
      for (const l of mailListeners) l()
    }
    return { data: {}, error: null }
  },
  async signUp({ email, options }: { email: string; password: string; options?: { data?: Row } }) {
    const p: Row = { id: uuid(), full_name: (options?.data?.full_name as string) ?? '', email: email.trim().toLowerCase(), phone_e164: null, meta: options?.data, has_password: true }
    db.profiles.push(p)
    setSession(makeSession(p.id as string), 'SIGNED_IN')
    return { data: { session }, error: null }
  },
  async updateUser({ data }: { data: Row }) {
    const p = db.profiles.find((x) => x.id === uid())
    if (p) p.meta = { ...((p.meta as Row) ?? {}), ...data }
    return { data: {}, error: null }
  },
  async signOut() { setSession(null, 'SIGNED_OUT'); return { error: null } },
}

// ---------------------------------------------------------------------------
// "RLS" simplificada
// ---------------------------------------------------------------------------
const roleIn = (pid: unknown, roles?: string[]) =>
  db.project_members.some((m) => m.project_id === pid && m.user_id === uid() && (!roles || roles.includes(m.role as string)))
const isOrgAdmin = (org: unknown) => db.organization_members.some((m) => m.org_id === org && m.user_id === uid() && ['owner', 'admin'].includes(m.role as string))
const isOrgMember = (org: unknown) => db.organization_members.some((m) => m.org_id === org && m.user_id === uid())
const projectOrg = (pid: unknown) => db.projects.find((p) => p.id === pid)?.org_id
const isStaff = (pid: unknown) => roleIn(pid, ['director', 'jefe_obra', 'colaborador']) || isOrgAdmin(projectOrg(pid))

const visible: Record<string, (r: Row) => boolean> = {
  projects: (r) => roleIn(r.id) || isOrgAdmin(r.org_id),
  project_members: (r) => roleIn(r.project_id) || isStaff(r.project_id),
  project_invitations: (r) => isStaff(r.project_id),
  organizations: (r) => isOrgMember(r.id),
  organization_members: (r) => isOrgMember(r.org_id),
  profiles: () => true,
  milestones: (r) => isStaff(r.project_id) || (roleIn(r.project_id) && !!r.client_visible),
  issues: (r) => isStaff(r.project_id) || (roleIn(r.project_id) && !!r.client_visible),
  issue_comments: (r) => canSeeIssue(r.issue_id),
  chat_messages: (r) => roleIn(r.project_id) || isStaff(r.project_id),
  documents: (r) => isStaff(r.project_id) || (roleIn(r.project_id) && !!r.client_visible),
  zones: (r) => roleIn(r.project_id) || isStaff(r.project_id),
  project_join_links: (r) => isStaff(r.project_id),
  budgets: (r) => isStaff(r.project_id) && !r.deleted_at,
  budget_chapters: (r) => isStaff(r.project_id),
  budget_items: (r) => isStaff(r.project_id),
  milestone_tasks: (r) => isStaff(r.project_id) || db.milestones.some((m) => m.id === r.milestone_id && m.client_visible && !m.deleted_at && roleIn(m.project_id)),
  client_payments: (r) => isStaff(r.project_id) || (roleIn(r.project_id) && !!r.client_visible && !r.deleted_at),
  document_comments: (r) => !r.deleted_at && canSeeDoc(r.document_id),
  weekly_updates: (r) => isStaff(r.project_id) || (roleIn(r.project_id) && !!r.published_at),
  weekly_stories: (r) => !r.deleted_at && (isStaff(r.project_id) || roleIn(r.project_id)),
  document_versions: (r) => isStaff(r.project_id) || db.documents.some((d) => d.id === r.document_id && d.current_version_id === r.id && roleIn(d.project_id) && d.client_visible),
}
function canSeeDoc(id: unknown) { const d = db.documents.find((x) => x.id === id); return !!d && !d.deleted_at && (isStaff(d.project_id) || (roleIn(d.project_id) && !!d.client_visible)) }
function canSeeIssue(id: unknown) { const i = db.issues.find((x) => x.id === id); return !!i && (isStaff(i.project_id) || (roleIn(i.project_id) && !!i.client_visible)) }
const canEdit = (pid: unknown) => roleIn(pid, ['director', 'jefe_obra'])
const denied = { data: null, error: { message: 'new row violates row-level security policy' } }

function embed(table: string, row: Row, sel: string): Row {
  const out = { ...row }
  const re = /(\w+)(?:!\w+)?\(([^)]*)\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(sel))) {
    const rel = m[1]
    if (rel === 'profiles') out.profiles = db.profiles.find((p) => p.id === row.user_id) ?? null
    if (rel === 'organizations') out.organizations = db.organizations.find((o) => o.id === row.org_id) ?? null
  }
  void table
  return out
}

class Query implements PromiseLike<{ data: unknown; error: unknown; count?: number }> {
  private filters: ((r: Row) => boolean)[] = []
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private sel = '*'
  private payload: Row | Row[] = {}
  private single = false
  private head = false
  private orderBy: { col: string; asc: boolean } | null = null
  private table: string
  constructor(table: string) { this.table = table }
  select(sel = '*', opts?: { head?: boolean }) { this.sel = sel; this.head = !!opts?.head; return this }
  insert(p: Row | Row[]) { this.op = 'insert'; this.payload = p; return this }
  update(p: Row) { this.op = 'update'; this.payload = p; return this }
  delete() { this.op = 'delete'; return this }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy = { col, asc: o?.ascending ?? true }; return this }
  maybeSingle() { this.single = true; return this }
  then<T1, T2>(ok?: (v: { data: unknown; error: unknown; count?: number }) => T1 | PromiseLike<T1>, ko?: (e: unknown) => T2 | PromiseLike<T2>) {
    return Promise.resolve().then(() => this.run()).then(ok, ko)
  }
  private run() {
    const rows = db[this.table] ?? (db[this.table] = [])
    const can = visible[this.table] ?? (() => true)
    if (this.op === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload]
      for (const r of list) {
        if (this.table === 'project_invitations') {
          if (!canEdit(r.project_id)) return { data: null, error: { message: 'Solo la jefa o jefe de reforma (o la dirección) puede invitar.' } }
          rows.push({ id: uuid(), created_at: now(), accepted_at: null, ...r })
        } else if (this.table === 'milestone_tasks') {
          const ms = db.milestones.find((m) => m.id === r.milestone_id)
          if (!ms || !canEdit(ms.project_id)) return denied
          const row: Row = { id: uuid(), sort: 0, weight: '1.00', done_at: null, done_by: null, created_at: now(), ...r, project_id: ms.project_id }
          if (row.done_at) row.done_by = uid()
          rows.push(row); recalcMilestone(row.milestone_id, row.done_at ? row : undefined); notify('milestone_tasks')
        } else if (this.table === 'budget_chapters' || this.table === 'budget_items') {
          const parent = this.table === 'budget_items' ? db.budget_chapters.find((c) => c.id === r.chapter_id) : r.parent_id ? db.budget_chapters.find((c) => c.id === r.parent_id) : null
          const budget = db.budgets.find((b) => b.id === (parent?.budget_id ?? r.budget_id))
          if (!budget || !canEdit(budget.project_id)) return denied
          const row: Row = { id: uuid(), sort: 0, ...r, budget_id: budget.id, project_id: budget.project_id }
          if (this.table === 'budget_items') { row.quantity = Number(row.quantity ?? 0).toFixed(3); row.unit_price = Number(row.unit_price ?? 0).toFixed(4); row.long_description ??= null; itemAmount(row) }
          else row.total_amount = '0.00'
          rows.push(row); recalcBudget(budget.id)
        } else if (this.table === 'project_join_links') {
          const role = r.role ?? 'cliente'
          if (!canEdit(r.project_id) || !['cliente', 'colaborador'].includes(role as string)) return denied
          if (rows.some((x) => x.project_id === r.project_id && x.role === role && !x.revoked_at)) return { data: null, error: { message: 'duplicate key value' } }
          rows.push({ id: uuid(), code: uuid().replace(/-/g, '').slice(0, 16), created_at: now(), revoked_at: null, created_by: uid(), ...r, role })
        } else if (this.table === 'weekly_updates' || this.table === 'weekly_stories') {
          if (!canEdit(r.project_id)) return denied
          if (this.table === 'weekly_updates' && rows.some((x) => x.project_id === r.project_id && x.week_start === r.week_start)) return { data: null, error: { message: 'duplicate key value' } }
          const row: Row = this.table === 'weekly_updates'
            ? { id: uuid(), created_at: now(), updated_at: now(), published_at: null, ...r, created_by: uid() }
            : { id: uuid(), created_at: now(), deleted_at: null, caption: null, ...r, created_by: uid() }
          rows.push(row)
          if (this.table === 'weekly_updates' && row.published_at) weeklyNotice(row)
          notify(this.table)
        } else if (this.table === 'document_comments') {
          const d = db.documents.find((x) => x.id === r.document_id)
          if (!d || !canSeeDoc(d.id)) return denied
          rows.push({ id: uuid(), created_at: now(), deleted_at: null, version_no: null, body: null, photo_path: null, file_path: null, file_name: null, file_mime: null, file_size: null, ...r, project_id: d.project_id, author_id: uid() })
          notify('document_comments')
        } else if (this.table === 'zones') {
          if (!canEdit(r.project_id)) return denied
          rows.push({ id: uuid(), sort: 0, deleted_at: null, created_at: now(), ...r }); notify('zones')
        } else if (this.table === 'client_payments') {
          const invoice = r.kind === 'factura'
          if (!canEdit(r.project_id) && !(invoice && isStaff(r.project_id) && r.created_by === uid() && !r.paid_at)) return denied
          const row = withTotal({ id: uuid(), kind: 'plazo', created_at: now(), updated_at: now(), deleted_at: null, client_visible: true, paid_at: null, invoice_number: null, invoice_path: null,
            paid_reported_at: null, paid_reported_by: null, paid_reported_note: null, paid_proof_path: null, supplier: null, vat_pct: '10.00', ...r, amount: Number(r.amount).toFixed(2) })
          rows.push(row); invoiceNotice(row, null); notify('client_payments')
        } else if (['milestones', 'issues', 'issue_comments', 'chat_messages', 'documents', 'document_versions'].includes(this.table)) {
          const pid = r.project_id
          const ok = this.table === 'chat_messages' ? roleIn(pid) && r.author_id === uid()
            : this.table === 'issues' ? isStaff(pid)
            : this.table === 'issue_comments' ? canSeeIssue(r.issue_id) && r.author_id === uid()
            : canEdit(pid)
          if (!ok) return denied
          const row: Row = { id: uuid(), created_at: now(), updated_at: now(), deleted_at: null, ...r }
          if (this.table === 'issues') {
            row.number = Math.max(0, ...rows.filter((x) => x.project_id === pid).map((x) => x.number as number)) + 1
            row.status ??= 'abierta'; row.priority ??= 'media'; row.kind ??= 'incidencia'
          }
          if (this.table === 'milestones') { row.progress_pct = Number(row.progress_pct ?? 0).toFixed(2); row.weight = Number(row.weight ?? 1).toFixed(2) }
          rows.push(row)
          if (this.table === 'document_versions') {
            const d = db.documents.find((x) => x.id === r.document_id); if (d) { d.current_version_id = row.id; d.updated_at = now() }
          }
          if (this.table === 'issue_comments') { const i = db.issues.find((x) => x.id === r.issue_id); if (i) i.updated_at = now() }
          waFromRow(this.table, row)
          notify(this.table)
        } else rows.push({ ...r })
      }
      return { data: null, error: null }
    }
    const match = rows.filter((r) => can(r) && this.filters.every((f) => f(r)))
    if (this.op === 'update') {
      if (['milestones', 'issues', 'documents'].includes(this.table) && match.some((r) => !canEdit(r.project_id))) return denied
      if (this.table === 'client_payments' && match.some((r) => !canEdit(r.project_id))) return denied
      if (this.table === 'client_payments') {
        for (const r of match) {
          const before = { ...r }
          Object.assign(r, this.payload); r.amount = Number(r.amount).toFixed(2); r.vat_pct = Number(r.vat_pct).toFixed(2); withTotal(r)
          invoiceNotice(r, before)
        }
        notify('client_payments')
        return { data: null, error: null }
      }
      if (this.table === 'weekly_updates' || this.table === 'weekly_stories') {
        if (match.some((r) => !canEdit(r.project_id))) return denied
        for (const r of match) {
          const was = r.published_at
          Object.assign(r, this.payload, { project_id: r.project_id, created_by: r.created_by })
          if ('updated_at' in r) r.updated_at = now()
          if (this.table === 'weekly_updates' && r.published_at && !was) weeklyNotice(r)
        }
        notify(this.table)
        return { data: null, error: null }
      }
      if (this.table === 'project_join_links' && match.some((r) => !canEdit(r.project_id))) return denied
      if (this.table === 'budget_items' || this.table === 'budget_chapters') {
        if (match.some((r) => !canEdit(r.project_id))) return denied
        for (const r of match) {
          Object.assign(r, this.payload)
          if (this.table === 'budget_items') { r.quantity = Number(r.quantity).toFixed(3); r.unit_price = Number(r.unit_price).toFixed(4); itemAmount(r) }
        }
        new Set(match.map((r) => r.budget_id)).forEach(recalcBudget)
        return { data: null, error: null }
      }
      if (this.table === 'milestone_tasks') {
        if (match.some((r) => !canEdit(r.project_id))) return denied
        for (const r of match) {
          const was = r.done_at
          Object.assign(r, this.payload)
          r.done_by = r.done_at ? (was ? r.done_by : uid()) : null
          recalcMilestone(r.milestone_id, r.done_at && !was ? r : undefined)
        }
        notify('milestone_tasks')
        return { data: null, error: null }
      }
      for (const r of match) {
        const wasClosed = ['resuelta', 'cerrada'].includes(r.status as string)
        Object.assign(r, this.payload)
        if ('updated_at' in r) r.updated_at = now()
        if (this.table === 'issues' && 'status' in this.payload) {
          const closed = ['resuelta', 'cerrada'].includes(r.status as string)
          if (closed && !wasClosed) r.resolved_at = now(); else if (!closed) r.resolved_at = null
        }
        if (this.table === 'client_payments') { r.amount = Number(r.amount).toFixed(2); r.vat_pct = Number(r.vat_pct).toFixed(2); withTotal(r) }
        if (this.table === 'milestones') { r.progress_pct = Number(r.progress_pct).toFixed(2); r.weight = Number(r.weight).toFixed(2) }
      }
      notify(this.table)
      return { data: null, error: null }
    }
    if (this.op === 'delete') {
      if (this.table === 'budget_chapters') {
        if (match.some((r) => !canEdit(r.project_id))) return denied
        const gone = new Set<unknown>(match.map((r) => r.id))
        let grew = true
        while (grew) { grew = false; for (const c of db.budget_chapters) if (!gone.has(c.id) && gone.has(c.parent_id)) { gone.add(c.id); grew = true } }
        db.budget_chapters = db.budget_chapters.filter((c) => !gone.has(c.id))
        db.budget_items = db.budget_items.filter((i) => !gone.has(i.chapter_id))
        new Set(match.map((r) => r.budget_id)).forEach(recalcBudget)
        return { data: null, error: null }
      }
      if (this.table === 'budget_items') {
        if (match.some((r) => !canEdit(r.project_id))) return denied
        db.budget_items = db.budget_items.filter((r) => !match.includes(r))
        new Set(match.map((r) => r.budget_id)).forEach(recalcBudget)
        return { data: null, error: null }
      }
      db[this.table] = rows.filter((r) => !match.includes(r)); return { data: null, error: null }
    }
    let data = match.map((r) => embed(this.table, r, this.sel))
    if (this.orderBy) {
      const { col, asc } = this.orderBy
      data = data.sort((a, b) => String(a[col] ?? '').localeCompare(String(b[col] ?? '')) * (asc ? 1 : -1))
    }
    if (this.head) return { data: null, error: null, count: data.length }
    return { data: this.single ? (data[0] ?? null) : data, error: null }
  }
}

async function rpc(name: string, args: Row = {}) {
  const me = uid()
  if (name === 'join_link_info' || name === 'join_link_request' || name === 'join_with_link') {
    const l = db.project_join_links?.find((x) => x.code === args.p_code && !x.revoked_at)
    if (!l) return name === 'join_link_info' ? { data: null, error: null } : { data: null, error: { message: 'Este enlace ya no es válido. Pide uno nuevo a tu equipo.' } }
    const pr = db.projects.find((x) => x.id === l.project_id)!
    if (name === 'join_link_info') {
      const first = (id: unknown) => String(db.profiles.find((x) => x.id === id)?.full_name ?? '').split(' ')[0]
      return { data: {
        project_id: pr.id, project_name: pr.name, city: pr.city, role: l.role, invited_by: first(l.created_by) || 'El equipo',
        members: db.project_members.filter((m) => m.project_id === pr.id).map((m) => first(m.user_id)).filter(Boolean),
      }, error: null }
    }
    if (name === 'join_link_request') {
      const email = String(args.p_email ?? '').trim().toLowerCase(); const nm = String(args.p_name ?? '').trim()
      if (!nm) return { data: null, error: { message: 'Escribe tu nombre.' } }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { data: null, error: { message: 'El email no es válido.' } }
      const inv = db.project_invitations.find((i) => i.project_id === pr.id && !i.accepted_at && String(i.email).toLowerCase() === email)
      if (inv) inv.full_name = nm
      else db.project_invitations.push({ id: uuid(), project_id: pr.id, email, full_name: nm, role: l.role, org_id: l.role === 'colaborador' ? pr.org_id : null, invited_by: l.created_by, created_at: now(), accepted_at: null })
      return { data: pr.id, error: null }
    }
    if (!me) return { data: null, error: { message: 'Necesitas entrar primero.' } }
    if (!db.project_members.some((m) => m.project_id === pr.id && m.user_id === me)) {
      db.project_members.push({ project_id: pr.id, user_id: me, role: l.role, org_id: l.role === 'colaborador' ? pr.org_id : null })
    }
    return { data: pr.id, error: null }
  }
  if (!me) return { data: null, error: { message: 'No autenticado' } }
  if (name === 'org_billing') {
    const o = db.organizations.find((x) => x.id === args.p_org)
    const m = db.organization_members.find((x) => x.org_id === args.p_org && x.user_id === uid())
    if (!o || !m) return { data: null, error: { message: 'No perteneces a esta empresa' } }
    o.plan ??= 'prueba'; o.subscription_status ??= 'trialing'; o.trial_ends_at ??= new Date(Date.now() + 9 * 86_400_000).toISOString()
    const limit = o.plan === 'prueba' || o.plan === 'autonomo' ? 3 : o.plan === 'estudio' ? 10 : null
    const active = db.projects.filter((p) => p.org_id === o.id && !p.deleted_at && !['finalizada', 'archivada'].includes(p.status as string)).length
    return { data: { plan: o.plan, status: o.subscription_status, trial_ends_at: o.trial_ends_at, interval: o.billing_interval ?? null,
      current_period_end: o.current_period_end ?? null, cancel_at_period_end: false, has_customer: !!o.stripe_customer_id,
      active_projects: active, limit, ok: true, is_admin: ['owner', 'admin'].includes(m.role as string) }, error: null }
  }
  if (name === 'set_whatsapp_opt_in') {
    const p = db.profiles.find((x) => x.id === uid())
    if (p) { if (args.p_phone) p.phone_e164 = args.p_phone; p.whatsapp_opt_in_at = args.p_on ? (p.whatsapp_opt_in_at ?? now()) : null }
    return { data: null, error: null }
  }
  if (name === 'create_organization') {
    const id = uuid()
    db.organizations.push({ id, name: args.p_name, tax_id: args.p_tax_id ?? null, brand_color: null, accent_color: null, settings: {}, default_retention_pct: '5.00', default_vat_pct: '10.00' })
    db.organization_members.push({ org_id: id, user_id: me, role: 'owner', job_title: null })
    return { data: id, error: null }
  }
  if (name === 'create_project') {
    if (!isOrgMember(args.p_org)) return { data: null, error: { message: 'No perteneces a esta organización' } }
    const org = db.organizations.find((o) => o.id === args.p_org)!
    const id = uuid()
    db.projects.unshift({
      id, org_id: args.p_org, name: args.p_name, code: null, type: args.p_type, status: 'planificada', address: args.p_address,
      city: args.p_city, province: args.p_province, start_date: args.p_start_date, planned_end_date: args.p_planned_end_date,
      contract_amount: Number(args.p_contract_amount ?? 0).toFixed(2), current_phase: null, next_milestone: null, next_milestone_date: null,
      retention_pct: org.default_retention_pct, vat_pct: org.default_vat_pct, created_at: now(), deleted_at: null,
    })
    db.project_members.push({ project_id: id, user_id: me, role: args.p_my_role, org_id: args.p_org })
    return { data: id, error: null }
  }
  if (name === 'document_comment_counts') {
    const by: Record<string, number> = {}
    for (const c of db.document_comments ?? []) if (c.project_id === args.p_project && !c.deleted_at && canSeeDoc(c.document_id)) by[c.document_id as string] = (by[c.document_id as string] ?? 0) + 1
    return { data: Object.entries(by).map(([document_id, comments]) => ({ document_id, comments, last_at: null })), error: null }
  }
  if (name === 'project_branding') {
    const pr = db.projects.find((p) => p.id === args.p_project)
    const o = pr && db.organizations.find((x) => x.id === pr.org_id)
    if (!pr || !o || !(roleIn(pr.id) || isOrgMember(o.id))) return { data: null, error: null }
    const st = (o.settings as Row) ?? {}
    return { data: { org_name: o.name, brand_color: o.brand_color ?? null, accent_color: o.accent_color ?? null, logo: st.logo ?? null, owner_blocks: st.owner_blocks ?? null, block_titles: st.block_titles ?? null, welcome: st.welcome ?? null }, error: null }
  }
  if (name === 'setup_project') {
    const pr = db.projects.find((p) => p.id === args.p_project)
    if (!pr || !canEdit(pr.id)) return { data: null, error: { message: 'Solo la dirección o el jefe de reforma pueden configurar la reforma' } }
    if (args.p_scope && !['integral', 'parcial'].includes(args.p_scope as string)) return { data: null, error: { message: 'Alcance no válido' } }
    const keep = (k: string, v: unknown) => { if (v !== undefined && v !== null && v !== '') pr[k] = v }
    keep('scope', args.p_scope); keep('payment_method', args.p_payment_method); keep('contract_signed_at', args.p_contract_signed_at); keep('contract_data', args.p_contract_data)
    keep('start_date', args.p_start_date); keep('planned_end_date', args.p_planned_end_date); keep('current_phase', args.p_current_phase)
    keep('next_milestone', args.p_next_milestone); keep('next_milestone_date', args.p_next_milestone_date)
    if (args.p_vat_pct != null) pr.vat_pct = Number(args.p_vat_pct).toFixed(2)
    const list = (args.p_payments as Row[]) ?? []
    const base = db.client_payments.filter((c) => c.project_id === pr.id && !c.deleted_at).length
    list.forEach((r, k) => db.client_payments.push(withTotal({ id: uuid(), project_id: pr.id, kind: 'plazo', concept: String(r.concept).trim(), amount: Number(r.amount).toFixed(2),
      vat_pct: pr.vat_pct, due_date: r.due_date || null, paid_at: null, invoice_number: null, invoice_path: null, milestone_id: null, sort: base + k, client_visible: true,
      created_by: me, created_at: now(), updated_at: now(), deleted_at: null, supplier: null, paid_reported_at: null, paid_reported_by: null, paid_reported_note: null, paid_proof_path: null })))
    notify('client_payments')
    return { data: list.length, error: null }
  }
  if (name === 'import_budget') {
    if (!canEdit(args.p_project)) return { data: null, error: { message: 'Solo la dirección facultativa y el jefe de reforma pueden importar presupuestos.' } }
    const tree = args.p_tree as BudgetTree
    if (!tree?.length) return { data: null, error: { message: 'El presupuesto no tiene capítulos.' } }
    const b = newBudget(args.p_project as string, String(args.p_name || 'Presupuesto'), String(args.p_source), (args.p_meta as Row) ?? {}, me)
    insertTree(b.id as string, b.project_id as string, tree, null); recalcBudget(b.id)
    if (args.p_make_current !== false) setCurrent(b)
    return { data: b.id, error: null }
  }
  if (name === 'set_current_budget') {
    const b = db.budgets.find((x) => x.id === args.p_budget && !x.deleted_at)
    if (!b || !canEdit(b.project_id)) return { data: null, error: { message: 'No puedes cambiar el presupuesto de esta reforma.' } }
    setCurrent(b); return { data: null, error: null }
  }
  if (name === 'copy_budget') {
    const src = db.budgets.find((x) => x.id === args.p_budget && !x.deleted_at)
    if (!src || !canEdit(src.project_id)) return { data: null, error: { message: 'No puedes copiar este presupuesto.' } }
    const b = newBudget(src.project_id as string, String(args.p_name || `${src.name} (copia)`), 'copia', { ...(src.bc3_meta as Row), copied_from: src.id }, me)
    const map = new Map<unknown, string>()
    for (const c of db.budget_chapters.filter((x) => x.budget_id === src.id)) map.set(c.id, uuid())
    for (const c of db.budget_chapters.filter((x) => x.budget_id === src.id)) db.budget_chapters.push({ ...c, id: map.get(c.id), budget_id: b.id, parent_id: c.parent_id ? map.get(c.parent_id) : null })
    for (const i of db.budget_items.filter((x) => x.budget_id === src.id)) db.budget_items.push({ ...i, id: uuid(), budget_id: b.id, chapter_id: map.get(i.chapter_id) })
    recalcBudget(b.id); return { data: b.id, error: null }
  }
  if (name === 'client_budget_summary') {
    const pid = args.p_project
    if (!roleIn(pid) && !isStaff(pid)) return { data: [], error: null }
    const b = db.budgets.find((x) => x.project_id === pid && x.is_current && !x.deleted_at)
    const p = db.projects.find((x) => x.id === pid)
    if (!b || !p) return { data: [], error: null }
    const vat = Number(p.vat_pct)
    return { data: db.budget_chapters.filter((c) => c.budget_id === b.id && !c.parent_id).sort((a, c) => (a.sort as number) - (c.sort as number)).map((c) => ({
      code: c.code, title: c.title, sort: c.sort, total: c.total_amount, total_with_vat: money(Number(c.total_amount) * (1 + vat / 100)), vat_pct: p.vat_pct,
    })), error: null }
  }
  if (name === 'claim_invitations') {
    const p = db.profiles.find((x) => x.id === me)!
    let n = 0
    for (const inv of db.project_invitations) {
      if (inv.accepted_at || (inv.email as string).toLowerCase() !== (p.email as string).toLowerCase()) continue
      if (!db.project_members.some((m) => m.project_id === inv.project_id && m.user_id === me)) {
        db.project_members.push({ project_id: inv.project_id, user_id: me, role: inv.role, org_id: inv.org_id ?? null })
      }
      inv.accepted_at = now()
      if (inv.full_name && !p.full_name) p.full_name = inv.full_name
      if (inv.phone_e164 && !p.phone_e164) p.phone_e164 = inv.phone_e164
      n++
    }
    return { data: n, error: null }
  }
  if (name === 'invoice_summary') {
    const pid = args.p_project
    if (!roleIn(pid) && !isStaff(pid)) return { data: [], error: null }
    const v = db.client_payments.filter((c) => c.project_id === pid && !c.deleted_at && c.kind === 'factura' && (isStaff(pid) || c.client_visible))
    const sum = (rows: Row[]) => (rows.reduce((a, c) => a + Math.round(Number(c.total) * 100), 0) / 100).toFixed(2)
    const pend = v.filter((c) => !c.paid_at && !c.paid_reported_at), rep = v.filter((c) => !c.paid_at && c.paid_reported_at), paid = v.filter((c) => c.paid_at)
    return { data: [{ pending_count: pend.length, pending_total: sum(pend), reported_count: rep.length, reported_total: sum(rep), paid_count: paid.length, paid_total: sum(paid) }], error: null }
  }
  if (name === 'report_invoice_paid') {
    const c = db.client_payments.find((x) => x.id === args.p_payment && !x.deleted_at && x.kind === 'factura')
    if (!c || !c.client_visible || !roleIn(c.project_id, ['cliente'])) return { data: null, error: { message: 'No puedes marcar esta factura.' } }
    if (c.paid_at) return { data: null, error: null }
    const before = { ...c }
    c.paid_reported_at = now(); c.paid_reported_by = me; c.paid_reported_note = (args.p_note as string) || null
    if (args.p_proof_path) c.paid_proof_path = args.p_proof_path
    invoiceNotice(c, before); notify('client_payments')
    return { data: null, error: null }
  }
  if (name === 'payment_summary') {
    const pid = args.p_project
    if (!roleIn(pid) && !isStaff(pid)) return { data: [], error: null }
    const v = db.client_payments.filter((c) => c.project_id === pid && !c.deleted_at && (c.kind ?? 'plazo') === 'plazo' && (isStaff(pid) || c.client_visible))
    const cents = (rows: Row[]) => rows.reduce((a, c) => a + Math.round(Number(c.total) * 100), 0)
    const today = new Date().toLocaleDateString('sv-SE')
    const unpaid = v.filter((c) => !c.paid_at)
    const next = unpaid.filter((c) => c.due_date).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))[0]
    const p = db.projects.find((x) => x.id === pid)!
    const eur = (c: number) => (c / 100).toFixed(2)
    return { data: [{
      contract_total: eur(Math.round(Math.round(Number(p.contract_amount) * 100) * (100 + Number(p.vat_pct)) / 100)),
      paid: eur(cents(v.filter((c) => c.paid_at))), pending: eur(cents(unpaid)),
      overdue: eur(cents(unpaid.filter((c) => c.due_date && (c.due_date as string) < today))),
      next_due_date: next?.due_date ?? null, next_due_total: next?.total ?? null,
    }], error: null }
  }
  if (name === 'project_progress') {
    const pid = args.p_project
    if (!roleIn(pid) && !isStaff(pid)) return { data: null, error: null }
    const ms = db.milestones.filter((m) => m.project_id === pid && !m.deleted_at)
    const w = ms.reduce((a, m) => a + Number(m.weight), 0)
    if (!w) return { data: null, error: null }
    return { data: (ms.reduce((a, m) => a + Number(m.weight) * Number(m.progress_pct), 0) / w).toFixed(1), error: null }
  }
  return { data: null, error: { message: `RPC ${name} no disponible en la demo` } }
}

seedBudgets()

// ---------------------------------------------------------------------------
// WhatsApp simulado: lo que el equipo escribe en Gable le llega al propietario con cabecera,
// y sus respuestas se enrutan igual que `wa_route_inbound` (cita → #T → últimas 24 h → chat).
// ---------------------------------------------------------------------------
export interface DemoWa { id: string; wa_message_id: string; to_user_id: string; project_id: string; header: string; body: string; issue_id: string | null; sent_at: string; inbound?: boolean }
let waLog: DemoWa[] = []
const waListeners = new Set<() => void>()
const waNotify = () => { waLog = [...waLog]; for (const l of waListeners) l() }
function waHeader(issueId: unknown) {
  const i = db.issues.find((x) => x.id === issueId); if (!i) return '*Chat de la reforma*'
  const z = db.zones.find((x) => x.id === i.zone_id)
  return `*${z?.name ?? 'Toda la casa'} · ${i.title}* #T${i.number}`
}
function waEnqueue(pid: unknown, author: unknown, header: string, body: unknown, issueId: unknown) {
  if (!author || !db.project_members.some((m) => m.project_id === pid && m.user_id === author && m.role !== 'cliente')) return
  const who = String(db.profiles.find((p) => p.id === author)?.full_name ?? '').split(' ')[0]
  for (const m of db.project_members.filter((x) => x.project_id === pid && x.role === 'cliente')) {
    const p = db.profiles.find((x) => x.id === m.user_id)
    if (!p?.phone_e164 || !p.whatsapp_opt_in_at) continue
    waLog = [...waLog, { id: uuid(), wa_message_id: `wamid.${uuid()}`, to_user_id: p.id as string, project_id: pid as string, header,
      body: `${who ? `${who}: ` : ''}${(body as string)?.trim() || '📷 Foto'}`, issue_id: (issueId as string) ?? null, sent_at: now() }]
  }
  waNotify()
}
function waFromRow(table: string, r: Row) {
  if (r.channel === 'whatsapp') return
  if (table === 'issue_comments') { const i = db.issues.find((x) => x.id === r.issue_id); if (i?.client_visible) waEnqueue(r.project_id, r.author_id, waHeader(i.id), r.body, i.id) }
  if (table === 'issues' && r.client_visible) waEnqueue(r.project_id, r.created_by, waHeader(r.id), r.description ?? r.title, r.id)
  if (table === 'chat_messages' && r.kind !== 'sistema') waEnqueue(r.project_id, r.author_id, '*Chat de la reforma*', r.body, null)
}
export const demoWa = {
  list: () => waLog,
  subscribe(fn: () => void) { waListeners.add(fn); return () => { waListeners.delete(fn) } },
  /** El propietario responde en WhatsApp. Devuelve dónde se ha guardado y por qué. */
  reply(userId: string, text: string, quoteWaId: string | null): { where: string; reason: string } {
    const mine = waLog.filter((o) => o.to_user_id === userId && !o.inbound)
    let pid: string | null = null; let issue: string | null = null; let reason = ''
    const cited = quoteWaId ? mine.find((o) => o.wa_message_id === quoteWaId) : undefined
    if (cited) { pid = cited.project_id; issue = cited.issue_id; reason = 'citando el aviso' }
    const ref = !reason && /#\s?t\s?(\d{1,6})/i.exec(text)
    if (ref) {
      const i = db.issues.find((x) => x.number === Number(ref[1]) && x.client_visible && !x.deleted_at
        && db.project_members.some((m) => m.project_id === x.project_id && m.user_id === userId && m.role === 'cliente'))
      if (i) { pid = i.project_id as string; issue = i.id as string; reason = `por la referencia #T${i.number}` }
    }
    const last = mine.filter((o) => Date.now() - new Date(o.sent_at).getTime() < 24 * 3600_000).at(-1)
    if (!reason && last) { pid = last.project_id; issue = last.issue_id; reason = 'por el último aviso' }
    if (!reason) { pid = (db.project_members.find((m) => m.user_id === userId && m.role === 'cliente')?.project_id as string) ?? null; reason = 'sin contexto, al chat general' }
    if (!pid) return { where: 'ningún sitio', reason: 'número desconocido' }
    if (issue) {
      db.issue_comments.push({ id: uuid(), issue_id: issue, project_id: pid, author_id: userId, body: text, photo_path: null, created_at: now(), channel: 'whatsapp' })
      const i = db.issues.find((x) => x.id === issue); if (i) i.updated_at = now()
      notify('issue_comments'); notify('issues')
    } else {
      db.chat_messages.push({ id: uuid(), project_id: pid, author_id: userId, kind: 'texto', body: text, photo_path: null, milestone_id: null, channel: 'whatsapp', created_at: now(), deleted_at: null })
      notify('chat_messages')
    }
    waLog = [...waLog, { id: uuid(), wa_message_id: `wamid.${uuid()}`, to_user_id: userId, project_id: pid, header: '', body: text, issue_id: issue, sent_at: now(), inbound: true }]
    waNotify()
    return { where: issue ? waHeader(issue).replace(/\*/g, '') : 'Chat de la reforma', reason }
  },
}
// Avisos ya recibidos por Lucía: los últimos mensajes del equipo en temas visibles y en el chat.
function seedWa() {
  const staffMsg = (r: Row) => db.project_members.some((m) => m.project_id === r.project_id && m.user_id === r.author_id && m.role !== 'cliente')
  const recent = [
    ...db.issue_comments.filter((c) => c.project_id === P1 && staffMsg(c) && db.issues.find((i) => i.id === c.issue_id)?.client_visible).map((c) => ({ t: 'issue_comments', r: c })),
    ...db.chat_messages.filter((c) => c.project_id === P1 && c.kind !== 'sistema' && staffMsg(c)).map((c) => ({ t: 'chat_messages', r: c })),
  ].sort((a, b) => String(a.r.created_at).localeCompare(String(b.r.created_at))).slice(-4)
  for (const { t, r } of recent) {
    waFromRow(t, r)
    const last = waLog.at(-1); if (last) last.sent_at = r.created_at as string
  }
}

seedWa()

export const supabaseConfigured = true
// Stripe simulado: elegir plan lo activa al momento (sin pago real).
const functions = {
  async invoke(name: string, opts: { body?: Row } = {}) {
    const o = db.organizations.find((x) => x.id === opts.body?.org_id)
    if (!o) return { data: null, error: { message: 'Empresa no encontrada' } }
    if (name === 'stripe-checkout') {
      Object.assign(o, { plan: opts.body?.plan, subscription_status: 'active', billing_interval: opts.body?.interval, stripe_customer_id: 'cus_demo',
        current_period_end: new Date(Date.now() + (opts.body?.interval === 'year' ? 365 : 30) * 86_400_000).toISOString() })
      return { data: { demo: true }, error: null }
    }
    return { data: { demo: true, error: 'En la demo no hay portal de Stripe: en Gable real se abre para cambiar tarjeta, descargar facturas o cancelar.' }, error: null }
  },
}
export const supabase = { auth, rpc, storage, channel, removeChannel, functions, from: (t: string) => new Query(t) }
