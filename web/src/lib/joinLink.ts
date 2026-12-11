import { supabase } from './supabase'

export type JoinRole = 'cliente' | 'colaborador'
export interface JoinLink { id: string; project_id: string; code: string; role: JoinRole; created_at: string; revoked_at: string | null }
export interface JoinInfo { project_id: string; project_name: string; city: string | null; role: JoinRole; invited_by: string; members: string[] }

// En la demo publicada el origen es el del visor; se muestra el dominio previsto.
const ORIGIN = import.meta.env.VITE_DEMO === '1' ? 'https://gable-obra.netlify.app' : window.location.origin
export const joinUrl = (code: string) => `${ORIGIN}/unirse/${code}`

/** Enlace activo de la reforma para ese rol; si no hay, lo crea (solo dirección y jefe de reforma). */
export async function getOrCreateJoinLink(projectId: string, role: JoinRole, me: string): Promise<JoinLink | null> {
  const { data } = await supabase.from('project_join_links').select('*').eq('project_id', projectId).eq('role', role).is('revoked_at', null).maybeSingle()
  if (data) return data as JoinLink
  const { error } = await supabase.from('project_join_links').insert({ project_id: projectId, role, created_by: me })
  if (error) return null
  const again = await supabase.from('project_join_links').select('*').eq('project_id', projectId).eq('role', role).is('revoked_at', null).maybeSingle()
  return (again.data as JoinLink) ?? null
}

/** Invalida el enlace actual y crea otro (por si se ha compartido con quien no debía). */
export async function regenerateJoinLink(link: JoinLink, me: string) {
  await supabase.from('project_join_links').update({ revoked_at: new Date().toISOString() }).eq('id', link.id)
  return getOrCreateJoinLink(link.project_id, link.role, me)
}

export function shareText(projectName: string, url: string, role: JoinRole) {
  return role === 'cliente'
    ? `Hola, te dejo el enlace para seguir la reforma «${projectName}» en Gable: avance, fotos, decisiones y pagos, todo en un sitio. Solo tienes que abrirlo y poner tu nombre y email, sin contraseñas.\n${url}`
    : `Te invito a la reforma «${projectName}» en Gable. Abre el enlace y entra con tu email:\n${url}`
}
