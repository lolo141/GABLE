// Planes de Gable. Todos incluyen lo mismo; cambian las reformas activas a la vez.
// Los precios reales los manda Stripe (STRIPE_PRICE_*); aquí solo se muestran. Precios sin IVA.
export type PlanCode = 'autonomo' | 'estudio' | 'empresa'
export interface PlanInfo { code: PlanCode; name: string; month: number; year: number; reformas: number | null; para: string }

export const PLANS: PlanInfo[] = [
  { code: 'autonomo', name: 'Autónomo', month: 39, year: 390, reformas: 3, para: 'Para el jefe de reforma que lleva sus propias reformas.' },
  { code: 'estudio', name: 'Estudio', month: 79, year: 790, reformas: 10, para: 'Para empresas pequeñas con varias reformas a la vez.' },
  { code: 'empresa', name: 'Empresa', month: 149, year: 1490, reformas: null, para: 'Reformas activas ilimitadas para todo tu equipo.' },
]
export const TRIAL_DAYS = 14
export const PLAN_FEATURES = [
  'Propietarios ilimitados y gratis',
  'Equipo ilimitado (jefes, arquitectos, colaboradores)',
  'Progreso por hitos, temas por estancia y chat',
  'Avisos y respuestas por WhatsApp',
  'Presupuesto BC3, plazos de pago y facturas',
  'Planos con comentarios y tu propia marca',
]
export const planName = (code: string) => PLANS.find((p) => p.code === code)?.name ?? (code === 'prueba' ? 'Prueba gratis' : code)

export interface Billing {
  plan: string; status: string; trial_ends_at: string; interval: 'month' | 'year' | null
  current_period_end: string | null; cancel_at_period_end: boolean; has_customer: boolean
  active_projects: number; limit: number | null; ok: boolean; is_admin: boolean
}
export const trialDaysLeft = (b: Billing) => Math.max(0, Math.ceil((new Date(b.trial_ends_at).getTime() - Date.now()) / 86_400_000))
