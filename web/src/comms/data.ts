import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useProjectChanges } from '../lib/realtime'
import type { ClientPayment, DocumentVersion, Issue, IssueKind, IssueStatus, Milestone, MilestoneTask, PaymentSummary, ProjectDocument } from '../lib/types'

/** Fases de la reforma. En el portal (`clientOnly`) se filtran las visibles aunque quien mire sea del equipo (vista previa). */
export function useMilestones(projectId: string | undefined, clientOnly = false) {
  const [items, setItems] = useState<Milestone[] | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('milestones').select('*').eq('project_id', projectId).is('deleted_at', null).order('sort')
    const rows = (data as Milestone[]) ?? []
    setItems(clientOnly ? rows.filter((m) => m.client_visible) : rows)
  }, [projectId, clientOnly])
  useEffect(() => { void reload() }, [reload])
  return { milestones: items, reload }
}

/** % global de la reforma calculado en Postgres (media ponderada de las fases). */
export function useProgress(projectId: string | undefined, deps: unknown[] = []) {
  const [value, setValue] = useState<number | null>(null)
  useEffect(() => {
    if (!projectId) return
    void supabase.rpc('project_progress', { p_project: projectId }).then(({ data }) => setValue(data === null || data === undefined ? null : Number(data)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, ...deps])
  return value
}

export function useIssues(projectId: string | undefined, clientOnly = false) {
  const [items, setItems] = useState<Issue[] | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('issues').select('*').eq('project_id', projectId).is('deleted_at', null).order('updated_at', { ascending: false })
    const rows = (data as Issue[]) ?? []
    setItems(clientOnly ? rows.filter((i) => i.client_visible) : rows)
  }, [projectId, clientOnly])
  useEffect(() => { void reload() }, [reload])
  useProjectChanges('issues', projectId, () => void reload())
  return { issues: items, reload }
}

export function useDocuments(projectId: string | undefined, clientOnly = false) {
  const [docs, setDocs] = useState<ProjectDocument[] | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('documents').select('*').eq('project_id', projectId).is('deleted_at', null).order('updated_at', { ascending: false })
    let rows = (data as ProjectDocument[]) ?? []
    if (clientOnly) rows = rows.filter((d) => d.client_visible)
    const ids = rows.map((d) => d.id)
    const { data: vs } = ids.length
      ? await supabase.from('document_versions').select('*').in('document_id', ids).order('version_no', { ascending: false })
      : { data: [] }
    const versions = (vs as DocumentVersion[]) ?? []
    setDocs(rows.map((d) => ({ ...d, document_versions: versions.filter((v) => v.document_id === d.id && (!clientOnly || v.id === d.current_version_id)) })))
  }, [projectId, clientOnly])
  useEffect(() => { void reload() }, [reload])
  return { docs, reload }
}

export const KIND_LABEL: Record<IssueKind, string> = { incidencia: 'Incidencia', decision: 'Decisión' }
export function statusLabel(kind: IssueKind, s: IssueStatus) {
  if (kind === 'decision') return { abierta: 'Pendiente de decidir', en_curso: 'En conversación', resuelta: 'Acordada', cerrada: 'Cerrada' }[s]
  return { abierta: 'Abierta', en_curso: 'En curso', resuelta: 'Resuelta', cerrada: 'Cerrada' }[s]
}
export function statusTone(s: IssueStatus): 'clay' | 'neutral' | 'green' | 'gray' {
  return s === 'abierta' ? 'clay' : s === 'en_curso' ? 'neutral' : s === 'resuelta' ? 'green' : 'gray'
}
export const PRIORITY_LABEL = { baja: 'Baja', media: 'Media', alta: 'Alta', urgente: 'Urgente' } as const

export const ROLE_SHORT: Record<string, string> = { director: 'Arquitecta', jefe_obra: 'Jefe de reforma', colaborador: 'Equipo', cliente: 'Propietario', subcontrata: 'Subcontrata' }

const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
export const formatTime = (iso: string) => timeFmt.format(new Date(iso))
export function dayLabel(iso: string) {
  const d = new Date(iso); const t = new Date()
  const key = (x: Date) => x.toDateString()
  if (key(d) === key(t)) return 'Hoy'
  const y = new Date(t); y.setDate(t.getDate() - 1)
  if (key(d) === key(y)) return 'Ayer'
  const s = dayFmt.format(d)
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export function relativeShort(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'ahora'
  if (mins < 60) return `hace ${mins} min`
  const h = Math.round(mins / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

export const URL_RE = /https?:\/\/[^\s<>"]+/gi

export function usePayments(projectId: string | undefined, clientOnly = false) {
  const [payments, setPayments] = useState<ClientPayment[] | null>(null)
  const [summary, setSummary] = useState<PaymentSummary | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const [{ data }, { data: s }] = await Promise.all([
      supabase.from('client_payments').select('*').eq('project_id', projectId).is('deleted_at', null).order('sort'),
      supabase.rpc('payment_summary', { p_project: projectId }),
    ])
    const rows = (data as ClientPayment[]) ?? []
    setPayments((clientOnly ? rows.filter((p) => p.client_visible) : rows).filter((p) => (p.kind ?? 'plazo') === 'plazo'))
    setSummary(((s as PaymentSummary[] | null) ?? [])[0] ?? null)
  }, [projectId, clientOnly])
  useEffect(() => { void reload() }, [reload])
  return { payments, summary, reload }
}

export function paymentState(p: ClientPayment): 'pagado' | 'vencido' | 'pendiente' {
  if (p.paid_at) return 'pagado'
  const today = new Date().toLocaleDateString('sv-SE')
  return p.due_date && p.due_date < today ? 'vencido' : 'pendiente'
}

/** Hitos de todas las fases de la reforma, agrupados por fase. */
export function useTasks(projectId: string | undefined) {
  const [tasks, setTasks] = useState<Record<string, MilestoneTask[]>>({})
  const reload = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('milestone_tasks').select('*').eq('project_id', projectId).order('sort')
    const g: Record<string, MilestoneTask[]> = {}
    for (const t of (data as MilestoneTask[]) ?? []) (g[t.milestone_id] ??= []).push(t)
    setTasks(g)
  }, [projectId])
  useEffect(() => { void reload() }, [reload])
  useProjectChanges('milestone_tasks', projectId, () => void reload())
  return { tasks, reload }
}
