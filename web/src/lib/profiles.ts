import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { ProjectRole } from './types'

export interface Person { id: string; name: string; role: ProjectRole; phone: string | null }

/** Personas de la reforma (nombre y rol) para pintar autores de mensajes y comentarios. */
export function useProjectPeople(projectId: string | undefined) {
  const [people, setPeople] = useState<Record<string, Person>>({})
  useEffect(() => {
    if (!projectId) return
    void supabase.from('project_members').select('user_id, role, profiles!project_members_user_id_fkey(full_name, email, phone_e164)').eq('project_id', projectId)
      .then(({ data }) => {
        const map: Record<string, Person> = {}
        for (const r of (data as unknown as { user_id: string; role: ProjectRole; profiles: { full_name: string; email: string; phone_e164: string | null } | null }[]) ?? []) {
          map[r.user_id] = { id: r.user_id, role: r.role, name: r.profiles?.full_name || r.profiles?.email || '—', phone: r.profiles?.phone_e164 ?? null }
        }
        setPeople(map)
      })
  }, [projectId])
  return people
}
