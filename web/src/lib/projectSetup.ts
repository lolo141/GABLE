// Montaje de una obra nueva: fases con sus hitos y plazos de pago a partir de la entrevista.
import { supabase } from './supabase'
import type { PlannedPhase } from './workTemplates'

/** Crea las fases (con sus hitos) del plan elegido. */
export async function createPlan(projectId: string, plan: PlannedPhase[]) {
  const { data: existing } = await supabase.from('milestones').select('sort').eq('project_id', projectId).is('deleted_at', null)
  const base = ((existing as { sort: number }[]) ?? []).length
  for (const [i, ph] of plan.entries()) {
    const id = crypto.randomUUID()
    const { error } = await supabase.from('milestones').insert({
      id, project_id: projectId, name: ph.pkg.name, start_date: ph.start, end_date: ph.end, weight: ph.weeks, sort: base + i, client_visible: true, progress_pct: 0,
    })
    if (error) throw new Error(error.message)
    if (ph.tasks.length) {
      const { error: e2 } = await supabase.from('milestone_tasks').insert(ph.tasks.map((name, k) => ({ milestone_id: id, project_id: projectId, name, sort: k })))
      if (e2) throw new Error(e2.message)
    }
  }
}

// Palabras del concepto de pago → fase del plan cuya fecha de fin marca el vencimiento.
const PHASE_HINTS: [RegExp, string][] = [
  [/demolici|desescombr/i, 'demoliciones'],
  [/instalaci|fontaner|electric/i, 'instalaciones'],
  [/tabiquer|pladur|techos/i, 'tabiqueria'],
  [/alicatad|ba[ñn]o/i, 'banos'],
  [/cocina/i, 'cocina'],
  [/suelo|pavimento|tarima/i, 'suelos'],
  [/carpinter|puertas|armario/i, 'carpinteria'],
  [/ventana/i, 'ventanas'],
  [/pintura/i, 'pintura'],
  [/estructura|forjado/i, 'estructura'],
  [/cubierta/i, 'cubierta'],
]

/** Fecha de vencimiento razonable para un plazo: firma → hoy/firma, entrega → fin, fase → fin de esa fase. */
export function dueDateFor(concept: string, plan: PlannedPhase[], ctx: { signed: string | null; start: string; end: string | null }): string | null {
  if (/firma|contrato|adelanto|anticipo|acopio|inicio|comienzo|empezar/i.test(concept)) return ctx.signed ?? ctx.start
  for (const [re, key] of PHASE_HINTS) {
    if (re.test(concept)) { const ph = plan.find((p) => p.pkg.key === key); if (ph) return ph.end }
  }
  if (/entrega|llaves|final de (?:la )?obra|fin de (?:la )?obra|terminaci[oó]n de (?:la )?obra|recepci|al terminar$/i.test(concept)) return ctx.end
  return null
}

export type PaymentPreset = 'hitos' | 'mitad' | 'tercios'
export const PAYMENT_PRESETS: Record<PaymentPreset, { label: string; rows: { pct: number; concept: string }[] }> = {
  hitos: { label: 'Por fases de obra', rows: [
    { pct: 20, concept: 'A la firma del contrato' }, { pct: 25, concept: 'Al terminar las demoliciones' },
    { pct: 25, concept: 'Al terminar las instalaciones' }, { pct: 20, concept: 'Al terminar los alicatados' }, { pct: 10, concept: 'A la entrega de llaves' }] },
  mitad: { label: '50 % al empezar y 50 % al terminar', rows: [{ pct: 50, concept: 'Al inicio de la obra' }, { pct: 50, concept: 'A la entrega de llaves' }] },
  tercios: { label: 'Tres pagos iguales', rows: [{ pct: 33.33, concept: 'A la firma del contrato' }, { pct: 33.33, concept: 'A mitad de obra' }, { pct: 33.34, concept: 'A la entrega de llaves' }] },
}
export const PAYMENT_METHODS = ['transferencia', 'domiciliación', 'financiación', 'bizum', 'efectivo', 'otro'] as const
