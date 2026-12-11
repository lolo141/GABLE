import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Issue, Zone } from '../lib/types'
import { Input, Select } from '../components/ui'

/** Estancias de la reforma (baño principal, cocina…). Los temas se agrupan por estancia. */
export function useZones(projectId: string | undefined) {
  const [zones, setZones] = useState<Zone[] | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('zones').select('*').eq('project_id', projectId).is('deleted_at', null).order('sort')
    setZones((data as Zone[]) ?? [])
  }, [projectId])
  useEffect(() => { void reload() }, [reload])
  return { zones, reload }
}

export const WHOLE_HOUSE = 'Toda la casa'

/**
 * Clasificación de un tema: de una estancia (o toda la casa) o de un trámite.
 * Los trámites se guardan como una «estancia» especial de la reforma con ese nombre, así se agrupan igual.
 */
export type TopicClass = 'estancia' | 'permisos' | 'certificado'
export const TOPIC_CLASSES: { key: TopicClass; label: string; icon: string; zone?: string }[] = [
  { key: 'estancia', label: 'Estancia', icon: '🏠' },
  { key: 'permisos', label: 'Permisos y licencias', icon: '📋', zone: 'Permisos y licencias' },
  { key: 'certificado', label: 'Certificado energético', icon: '⚡', zone: 'Certificado energético' },
]
const PAPERWORK = /permiso|licencia|certificad|energ/i
export const isPaperwork = (name: string | null | undefined) => PAPERWORK.test(name ?? '')
export const classOfZone = (name: string | null | undefined): TopicClass =>
  /certificad|energ/i.test(name ?? '') ? 'certificado' : /permiso|licencia/i.test(name ?? '') ? 'permisos' : 'estancia'

/** Devuelve el id de la «estancia» del trámite, creándola si la reforma aún no la tiene. */
export async function paperworkZone(projectId: string, zones: Zone[] | null, cls: TopicClass): Promise<string | null> {
  const def = TOPIC_CLASSES.find((c) => c.key === cls)
  if (!def?.zone) return null
  const found = (zones ?? []).find((z) => classOfZone(z.name) === cls)
  if (found) return found.id
  const id = crypto.randomUUID()
  const sort = Math.max(0, ...(zones ?? []).map((z) => z.sort)) + 1000
  const { error } = await supabase.from('zones').insert({ id, project_id: projectId, name: def.zone, sort })
  return error ? null : id
}

export function zoneIcon(name: string | null | undefined) {
  const n = (name ?? '').toLowerCase()
  if (!n) return '🏡'
  if (/certificad|energ/.test(n)) return '⚡'
  if (/permiso|licencia/.test(n)) return '📋'
  if (/baño|aseo/.test(n)) return '🛁'
  if (/cocina/.test(n)) return '🍳'
  if (/salón|salon|comedor|estar/.test(n)) return '🛋️'
  if (/dormitorio|habitaci/.test(n)) return '🛏️'
  if (/entrada|pasillo|recibidor|hall/.test(n)) return '🚪'
  if (/cubierta|tejado/.test(n)) return '🏠'
  if (/fachada/.test(n)) return '🧱'
  if (/parcela|jard|exterior|urbaniz/.test(n)) return '🌳'
  if (/terraza|balc/.test(n)) return '🌿'
  if (/garaje/.test(n)) return '🚗'
  if (/planta|cimentaci/.test(n)) return '🏗️'
  return '📍'
}

export interface ZoneGroup { key: string; name: string; icon: string; items: Issue[] }

/** Agrupa temas por estancia, en el orden de las estancias; los que no tienen van a «Toda la casa» al final. */
export function groupByZone(items: Issue[], zones: Zone[] | null): ZoneGroup[] {
  const order = new Map((zones ?? []).map((z, i) => [z.id, i]))
  const groups = new Map<string, ZoneGroup>()
  for (const it of items) {
    const z = (zones ?? []).find((x) => x.id === it.zone_id)
    const key = z?.id ?? '_'
    if (!groups.has(key)) groups.set(key, { key, name: z?.name ?? WHOLE_HOUSE, icon: zoneIcon(z?.name), items: [] })
    groups.get(key)!.items.push(it)
  }
  // Primero las estancias, luego «Toda la casa» y al final los trámites (permisos, certificado).
  const rank = (g: ZoneGroup) => (isPaperwork(g.name) ? 2e9 + (order.get(g.key) ?? 0) : order.get(g.key) ?? 1e9)
  return [...groups.values()].sort((a, b) => rank(a) - rank(b))
}

export function ZoneHeader({ group, extra }: { group: ZoneGroup; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sand-100 text-base" aria-hidden>{group.icon}</span>
      <h3 className="font-semibold text-gable-900">{group.name}</h3>
      <span className="rounded-full bg-sand-100 px-2 py-0.5 text-xs font-medium text-gable-700">{group.items.length}</span>
      {extra}
    </div>
  )
}

/** Selector de estancia con opción de crear una nueva al vuelo. Devuelve el id (o '' para toda la casa). */
export function ZonePicker({ projectId, zones, value, onChange, onCreated }: {
  projectId: string; zones: Zone[] | null; value: string; onChange: (id: string) => void; onCreated?: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  async function create() {
    const n = name.trim(); if (!n) { setAdding(false); return }
    const id = crypto.randomUUID()
    const sort = Math.max(0, ...(zones ?? []).map((z) => z.sort)) + 1
    const { error } = await supabase.from('zones').insert({ id, project_id: projectId, name: n, sort })
    if (!error) { onCreated?.(); onChange(id) }
    setAdding(false); setName('')
  }
  if (adding) return (
    <div className="flex gap-2">
      <Input autoFocus aria-label="Nueva estancia" placeholder="Terraza, baño 2…" value={name} onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void create() } }} />
      <button type="button" className="rounded-lg bg-gable-800 px-3 text-sm font-medium text-white" onClick={() => void create()}>Añadir</button>
    </div>
  )
  return (
    <Select aria-label="Estancia" value={value} onChange={(e) => e.target.value === '__new' ? setAdding(true) : onChange(e.target.value)}>
      <option value="">{zoneIcon(null)} {WHOLE_HOUSE}</option>
      {(zones ?? []).filter((z) => !isPaperwork(z.name) || z.id === value).map((z) => <option key={z.id} value={z.id}>{zoneIcon(z.name)} {z.name}</option>)}
      <option value="__new">+ Nueva estancia…</option>
    </Select>
  )
}
