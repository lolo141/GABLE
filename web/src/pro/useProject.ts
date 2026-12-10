import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'

export function useProject(id: string | undefined) {
  const { projectRoles } = useAuth()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const reload = useCallback(async () => {
    if (!id) return
    const { data } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
    setProject((data as Project) ?? null)
  }, [id])
  useEffect(() => { void reload() }, [reload])
  const role = projectRoles.find((r) => r.project_id === id)?.role ?? null
  return { project, reload, role, isDirector: role === 'director', canEdit: role === 'director' || role === 'jefe_obra' }
}
