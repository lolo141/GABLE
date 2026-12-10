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
