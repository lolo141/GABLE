// Tipos mínimos de la fase (a). Se sustituirán por los generados con `supabase gen types`.
export type OrgRole = 'owner' | 'admin' | 'member'
export type ProjectRole = 'director' | 'jefe_obra' | 'colaborador' | 'cliente' | 'subcontrata'
export type ProjectType = 'reforma' | 'obra_nueva' | 'rehabilitacion' | 'otra'
export type ProjectStatus = 'planificada' | 'en_curso' | 'pausada' | 'finalizada' | 'archivada'

export const STAFF_ROLES: ProjectRole[] = ['director', 'jefe_obra', 'colaborador']

export interface Profile {
  id: string
  full_name: string
  email: string | null
  phone_e164: string | null
}

export interface Organization {
  id: string
  name: string
  tax_id: string | null
  brand_color: string | null
  accent_color?: string | null
  settings?: import('./branding').OrgSettings | null
  default_retention_pct: string
  default_vat_pct: string
}

export interface OrgMembership {
  org_id: string
  role: OrgRole
  organizations: Organization
}

export interface Project {
  id: string
  org_id: string
  name: string
  code: string | null
  type: ProjectType
  status: ProjectStatus
  address: string | null
  city: string | null
  province: string | null
  start_date: string | null
  planned_end_date: string | null
  contract_amount: string
  current_phase: string | null
  next_milestone: string | null
  next_milestone_date: string | null
  retention_pct: string
  vat_pct: string
}

export interface ProjectMember {
  project_id: string
  user_id: string
  role: ProjectRole
  org_id: string | null
  profiles: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone_e164'> | null
}

export interface Invitation {
  id: string
  project_id: string
  email: string
  full_name: string | null
  phone_e164: string | null
  role: ProjectRole
  created_at: string
  accepted_at: string | null
}

export type IssueKind = 'incidencia' | 'decision'
export type IssueStatus = 'abierta' | 'en_curso' | 'resuelta' | 'cerrada'
export type IssuePriority = 'baja' | 'media' | 'alta' | 'urgente'
export type ChatKind = 'texto' | 'foto' | 'enlace' | 'hito' | 'incidencia' | 'sistema' | 'archivo' | 'documento'
export type DocumentCategory = 'plano' | 'plan_obra' | 'licencia' | 'contrato' | 'memoria' | 'otro'

export interface Milestone {
  id: string
  project_id: string
  name: string
  description: string | null
  start_date: string
  end_date: string
  progress_pct: string
  weight: string
  sort: number
  client_visible: boolean
}

export interface Issue {
  id: string
  project_id: string
  number: number
  kind: IssueKind
  title: string
  description: string | null
  priority: IssuePriority
  status: IssueStatus
  assignee_id: string | null
  due_date: string | null
  milestone_id: string | null
  zone_id?: string | null
  resolved_at?: string | null
  photo_path: string | null
  client_visible: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface IssueComment {
  id: string
  issue_id: string
  project_id: string
  author_id: string
  body: string | null
  photo_path: string | null
  created_at: string
  channel?: 'app' | 'whatsapp'
  file_path?: string | null
  file_name?: string | null
  file_mime?: string | null
  file_size?: number | null
  document_id?: string | null
}

export interface ChatMessage {
  id: string
  project_id: string
  author_id: string | null
  kind: ChatKind
  body: string | null
  photo_path: string | null
  link_url: string | null
  milestone_id: string | null
  issue_id: string | null
  channel: 'app' | 'whatsapp'
  created_at: string
  file_path?: string | null
  file_name?: string | null
  file_mime?: string | null
  file_size?: number | null
  document_id?: string | null
}

export interface DocumentVersion {
  id: string
  document_id: string
  version_no: number
  storage_path: string
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  notes: string | null
  uploaded_by: string | null
  created_at: string
}

export interface ProjectDocument {
  id: string
  project_id: string
  category: DocumentCategory
  title: string
  client_visible: boolean
  current_version_id: string | null
  updated_at: string
  document_versions?: DocumentVersion[]
}

export interface ClientPayment {
  id: string
  project_id: string
  concept: string
  amount: string
  vat_pct: string
  total: string
  due_date: string | null
  paid_at: string | null
  invoice_number: string | null
  invoice_path: string | null
  milestone_id: string | null
  sort: number
  client_visible: boolean
  kind?: 'plazo' | 'factura'
  supplier?: string | null
  created_by?: string | null
  created_at?: string
  paid_reported_at?: string | null
  paid_reported_by?: string | null
  paid_reported_note?: string | null
  paid_proof_path?: string | null
}

export interface InvoiceSummary { pending_count: number; pending_total: string; reported_count: number; reported_total: string; paid_count: number; paid_total: string }

export interface PaymentSummary {
  contract_total: string | null
  paid: string
  pending: string
  overdue: string
  next_due_date: string | null
  next_due_total: string | null
}

export interface MilestoneTask {
  id: string
  milestone_id: string
  project_id: string
  name: string
  sort: number
  weight: string
  done_at: string | null
  done_by: string | null
}

export interface Zone {
  id: string
  project_id: string
  name: string
  sort: number
}

export type BudgetSource = 'bc3' | 'manual' | 'copia'
export interface Budget {
  id: string
  project_id: string
  name: string
  version: number
  is_current: boolean
  source: BudgetSource
  bc3_meta: Record<string, unknown>
  total_amount: string
  created_by: string | null
  created_at: string
}
export interface BudgetChapter { id: string; budget_id: string; project_id: string; parent_id: string | null; code: string; title: string; sort: number; total_amount: string }
export interface BudgetItem {
  id: string; budget_id: string; chapter_id: string; project_id: string; code: string; unit: string
  short_description: string; long_description: string | null; quantity: string; unit_price: string; amount: string; sort: number
}
export interface ClientBudgetChapter { code: string; title: string; sort: number; total: string; total_with_vat: string; vat_pct: string }

export interface WeeklyUpdate {
  id: string
  project_id: string
  week_start: string
  summary: string
  created_by: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface WeeklyStory {
  id: string
  project_id: string
  week_start: string
  photo_path: string | null
  caption: string | null
  created_by: string | null
  created_at: string
  deleted_at: string | null
}
