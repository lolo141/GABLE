// Cliente de Supabase simulado en memoria para la demo publicada como página (sin red).
// Implementa solo lo que usa la app y reproduce las reglas de RLS de la migración
// de forma simplificada. Los datos son los del seed y se pierden al recargar.
import type { Session } from '@supabase/supabase-js'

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
    { id: LUCIA, full_name: 'Lucía Fernández', email: 'lucia.fernandez@demo.gable.app', phone_e164: '+34600000004' },
    { id: PABLO, full_name: 'Pablo Santos', email: 'pablo.santos@demo.gable.app', phone_e164: '+34600000005' },
  ],
  organizations: [
    { id: ESTUDIO, name: 'Estudio Lumbre Arquitectura', tax_id: 'B00000001', brand_color: '#1F4E5F', default_retention_pct: '5.00', default_vat_pct: '10.00' },
    { id: RIBERA, name: 'Construcciones Ribera S.L.', tax_id: 'B00000002', brand_color: '#B5562B', default_retention_pct: '5.00', default_vat_pct: '10.00' },
  ],
  organization_members: [
    { org_id: ESTUDIO, user_id: ANA, role: 'owner', job_title: 'Arquitecta, directora de obra' },
    { org_id: RIBERA, user_id: MARTA, role: 'owner', job_title: 'Gerente' },
    { org_id: RIBERA, user_id: JORGE, role: 'member', job_title: 'Jefe de obra' },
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
}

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
  async signInWithOtp({ email, options }: { email: string; options?: { shouldCreateUser?: boolean; emailRedirectTo?: string } }) {
    const addr = email.trim().toLowerCase()
    let p = db.profiles.find((x) => (x.email as string).toLowerCase() === addr)
    if (!p && options?.shouldCreateUser) {
      p = { id: uuid(), full_name: '', email: addr, phone_e164: null }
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
}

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
          if (!roleIn(r.project_id, ['director'])) return { data: null, error: { message: 'Solo la dirección facultativa puede invitar.' } }
          rows.push({ id: uuid(), created_at: now(), accepted_at: null, ...r })
        } else rows.push({ ...r })
      }
      return { data: null, error: null }
    }
    const match = rows.filter((r) => can(r) && this.filters.every((f) => f(r)))
    if (this.op === 'update') { for (const r of match) Object.assign(r, this.payload); return { data: null, error: null } }
    if (this.op === 'delete') { db[this.table] = rows.filter((r) => !match.includes(r)); return { data: null, error: null } }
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
  if (!me) return { data: null, error: { message: 'No autenticado' } }
  if (name === 'create_organization') {
    const id = uuid()
    db.organizations.push({ id, name: args.p_name, tax_id: args.p_tax_id ?? null, brand_color: null, default_retention_pct: '5.00', default_vat_pct: '10.00' })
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
  return { data: null, error: { message: `RPC ${name} no disponible en la demo` } }
}

export const supabaseConfigured = true
export const supabase = { auth, rpc, from: (t: string) => new Query(t) }
