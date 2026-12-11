// Plantillas de trabajos para montar el plan de reforma al crear una reforma u reforma nueva.
// Cada trabajo se convierte en una fase con sus hitos; las semanas son una estimación editable.
import type { ProjectType } from './types'

export interface WorkPackage {
  key: string
  icon: string
  name: string          // nombre de la fase
  label: string         // texto del botón en el asistente
  weeks: number
  tasks: string[]
  overlap?: number      // semanas que puede solaparse con la fase anterior
  types: ProjectType[]  // tipos de reforma donde aparece
  preselect?: ProjectType[]
}

const R: ProjectType[] = ['reforma', 'rehabilitacion', 'otra']
const N: ProjectType[] = ['obra_nueva']
const ALL: ProjectType[] = ['reforma', 'rehabilitacion', 'obra_nueva', 'otra']

export const WORK_PACKAGES: WorkPackage[] = [
  { key: 'demoliciones', icon: '🔨', label: 'Demoliciones', name: 'Demoliciones y desescombro', weeks: 2, types: R, preselect: R,
    tasks: ['Protección de zonas comunes', 'Demolición de tabiques', 'Picado de alicatados y suelos', 'Retirada de escombros'] },
  { key: 'tierras', icon: '🚜', label: 'Movimiento de tierras', name: 'Movimiento de tierras', weeks: 4, types: N, preselect: N,
    tasks: ['Replanteo', 'Desbroce', 'Excavación', 'Retirada de tierras'] },
  { key: 'cimentacion', icon: '🧱', label: 'Cimentación', name: 'Cimentación y saneamiento', weeks: 6, types: N, preselect: N,
    tasks: ['Saneamiento enterrado', 'Armado de zapatas', 'Hormigonado', 'Solera'] },
  { key: 'estructura', icon: '🏗️', label: 'Estructura', name: 'Estructura', weeks: 16, types: ALL, preselect: N,
    tasks: ['Pilares planta baja', 'Forjado planta primera', 'Pilares planta primera', 'Forjado de cubierta', 'Escaleras', 'Desencofrado y revisión'] },
  { key: 'cubierta', icon: '🏠', label: 'Cubierta', name: 'Cubierta', weeks: 6, types: ALL, preselect: N,
    tasks: ['Aislamiento', 'Impermeabilización', 'Teja o acabado', 'Canalones y bajantes'] },
  { key: 'fachada', icon: '🧱', label: 'Fachada y cerramientos', name: 'Cerramientos y fachada', weeks: 10, types: ALL, preselect: N,
    tasks: ['Fábrica de ladrillo', 'Aislamiento térmico', 'Revestimiento exterior', 'Remates'] },
  { key: 'instalaciones', icon: '⚡', label: 'Fontanería y electricidad', name: 'Instalaciones de fontanería y electricidad', weeks: 5, overlap: 1, types: ALL, preselect: ALL,
    tasks: ['Replanteo de puntos con el propietario', 'Rozas', 'Tuberías de agua y desagües', 'Cableado eléctrico', 'Prueba de presión', 'Cuadro eléctrico', 'Boletín eléctrico'] },
  { key: 'clima', icon: '🌡️', label: 'Calefacción y aire', name: 'Climatización y calefacción', weeks: 2, overlap: 1, types: ALL,
    tasks: ['Preinstalación de aire acondicionado', 'Radiadores o suelo radiante', 'Caldera o aerotermia', 'Puesta en marcha'] },
  { key: 'tabiqueria', icon: '📐', label: 'Tabiques y techos', name: 'Tabiquería y falsos techos', weeks: 4, overlap: 2, types: ALL, preselect: ALL,
    tasks: ['Replanteo de tabiques', 'Placas de yeso', 'Falsos techos', 'Tapado de rozas', 'Cintas y masillas'] },
  { key: 'banos', icon: '🛁', label: 'Baños', name: 'Baños', weeks: 3, types: ALL, preselect: R,
    tasks: ['Impermeabilización de la ducha', 'Alicatado', 'Plato de ducha o bañera', 'Sanitarios y grifería', 'Mampara y accesorios'] },
  { key: 'cocina', icon: '🍳', label: 'Cocina', name: 'Cocina', weeks: 3, overlap: 2, types: ALL, preselect: R,
    tasks: ['Frente o alicatado', 'Montaje de muebles', 'Medición de encimera', 'Montaje de encimera', 'Electrodomésticos'] },
  { key: 'suelos', icon: '🪵', label: 'Suelos', name: 'Suelos', weeks: 2, types: ALL,
    tasks: ['Nivelación', 'Colocación del suelo', 'Rodapié'] },
  { key: 'ventanas', icon: '🪟', label: 'Ventanas', name: 'Ventanas y carpintería exterior', weeks: 2, overlap: 1, types: ALL,
    tasks: ['Medición', 'Fabricación', 'Montaje', 'Sellado y persianas'] },
  { key: 'carpinteria', icon: '🚪', label: 'Puertas y armarios', name: 'Puertas y armarios', weeks: 3, types: ALL, preselect: ALL,
    tasks: ['Premarcos', 'Puertas de paso', 'Armarios a medida', 'Herrajes y ajustes'] },
  { key: 'pintura', icon: '🎨', label: 'Pintura', name: 'Pintura', weeks: 2, types: ALL, preselect: ALL,
    tasks: ['Lijado y emplastecido', 'Imprimación', 'Primera mano', 'Segunda mano y remates'] },
  { key: 'exterior', icon: '🌳', label: 'Parcela y exterior', name: 'Urbanización de parcela', weeks: 6, types: N, preselect: N,
    tasks: ['Muros y vallado', 'Pavimentos exteriores', 'Jardinería', 'Acometidas'] },
  { key: 'entrega', icon: '🔑', label: 'Limpieza y entrega', name: 'Limpieza y entrega de llaves', weeks: 1, types: ALL, preselect: ALL,
    tasks: ['Limpieza final', 'Repaso de remates con el propietario', 'Entrega de documentación y garantías', 'Entrega de llaves'] },
]

const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n); return t.toLocaleDateString('sv-SE') }

export interface PlannedPhase { pkg: WorkPackage; weeks: number; start: string; end: string; tasks: string[] }

/** Encadena los trabajos elegidos en el orden lógico de reforma, con solapes razonables. */
export function planPhases(selected: { key: string; weeks: number; tasks: string[] }[], startISO: string, packages: WorkPackage[] = WORK_PACKAGES): PlannedPhase[] {
  const order = packages.map((p) => p.key)
  const chosen = [...selected].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
  let cursor = startISO
  return chosen.filter((s) => packages.some((p) => p.key === s.key)).map((s, i) => {
    const pkg = packages.find((p) => p.key === s.key)!
    const overlapDays = i === 0 ? 0 : Math.min((pkg.overlap ?? 0) * 7, Math.max(0, s.weeks * 7 - 7))
    const start = addDays(cursor, -overlapDays)
    const end = addDays(start, s.weeks * 7 - 1)
    cursor = addDays(end, 1) > cursor ? addDays(end, 1) : cursor
    return { pkg, weeks: s.weeks, start, end, tasks: s.tasks }
  })
}
