import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { OrgMembership, Profile, ProjectRole } from '../lib/types'
import { STAFF_ROLES } from '../lib/types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  orgs: OrgMembership[]
  projectRoles: { project_id: string; role: ProjectRole }[]
  loading: boolean
  /** true si la persona trabaja en alguna organización o reforma (vista profesional). */
  isProfessional: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

/** Al cerrar sesión se vuelve a la bienvenida, no a la pantalla de acceso. */
let signedOutByUser = false
export function signedOutByUserNow() { return signedOutByUser }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [orgs, setOrgs] = useState<OrgMembership[]>([])
  const [projectRoles, setProjectRoles] = useState<{ project_id: string; role: ProjectRole }[]>([])
  const [loading, setLoading] = useState(true)
  const bootstrapped = useRef<string | null>(null)

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null); setOrgs([]); setProjectRoles([]); setLoading(false)
      return
    }
    const uid = s.user.id
    // Una vez por sesión: aceptar invitaciones pendientes y crear la organización pedida al registrarse.
    if (bootstrapped.current !== uid) {
      bootstrapped.current = uid
      setLoading(true)
      await supabase.rpc('claim_invitations')
      // Móvil y consentimiento de WhatsApp que el propietario dejó al unirse con el enlace.
      const waPhone = s.user.user_metadata?.wa_phone as string | undefined
      if (waPhone) {
        await supabase.rpc('set_whatsapp_opt_in', { p_on: true, p_phone: waPhone })
        await supabase.auth.updateUser({ data: { wa_phone: null } })
      }
      const pendingOrg = s.user.user_metadata?.org_name as string | undefined
      if (pendingOrg) {
        const { count } = await supabase.from('organization_members').select('org_id', { count: 'exact', head: true }).eq('user_id', uid)
        if (!count) await supabase.rpc('create_organization', { p_name: pendingOrg, p_tax_id: s.user.user_metadata?.org_tax_id ?? null })
        await supabase.auth.updateUser({ data: { org_name: null, org_tax_id: null } })
      }
    }
    const [p, o, r] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, phone_e164').eq('id', uid).maybeSingle(),
      supabase.from('organization_members').select('org_id, role, organizations(*)').eq('user_id', uid),
      supabase.from('project_members').select('project_id, role').eq('user_id', uid),
    ])
    setProfile((p.data as Profile) ?? null)
    setOrgs((o.data as unknown as OrgMembership[]) ?? [])
    setProjectRoles((r.data as { project_id: string; role: ProjectRole }[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); void load(data.session) })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) signedOutByUser = false
      setSession(s)
      // Usuario nuevo en este navegador: bloquear rutas hasta aceptar invitaciones y cargar roles.
      if (s && s.user.id !== bootstrapped.current) setLoading(true)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Fuera del callback para no bloquear el cliente de Auth.
        setTimeout(() => { void load(s) }, 0)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const value: AuthState = {
    session, profile, orgs, projectRoles, loading,
    isProfessional: orgs.length > 0 || projectRoles.some((r) => STAFF_ROLES.includes(r.role)),
    refresh: () => load(session),
    signOut: async () => { signedOutByUser = true; await supabase.auth.signOut(); bootstrapped.current = null },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
