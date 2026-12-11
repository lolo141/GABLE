import { authRedirect } from './redirects'
import { supabase } from './supabase'
import type { ProjectRole } from './types'

/**
 * Crea la invitación (protegida por RLS: solo la dirección) y envía el magic link.
 * Al abrirlo, la persona entra y `claim_invitations()` la añade a la reforma.
 */
export async function inviteToProject(args: {
  projectId: string; email: string; role: ProjectRole; fullName?: string; phone?: string | null; invitedBy: string
}): Promise<string | null> {
  const email = args.email.trim().toLowerCase()
  const { error } = await supabase.from('project_invitations').insert({
    project_id: args.projectId, email, role: args.role, full_name: args.fullName || null,
    phone_e164: args.phone ?? null, invited_by: args.invitedBy,
  })
  if (error) return error.message
  return sendAccessLink(email, args.role === 'cliente' ? '/portal' : '/app')
}

export async function sendAccessLink(email: string, next: string): Promise<string | null> {
  // shouldCreateUser: el invitado aún no tiene cuenta; el enlace la crea al abrirlo.
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: authRedirect(next) } })
  return error ? error.message : null
}
