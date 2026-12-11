import { useEffect, useRef } from 'react'
import { supabase } from './supabase'

/** Llama a `onChange` cuando cambia `table` para la reforma dada (chat y comentarios en directo). */
export function useProjectChanges(table: string, projectId: string | undefined, onChange: () => void) {
  const cb = useRef(onChange)
  useEffect(() => { cb.current = onChange })
  useEffect(() => {
    if (!projectId) return
    const channel = supabase
      .channel(`${table}:${projectId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `project_id=eq.${projectId}` }, () => cb.current())
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [table, projectId])
}
