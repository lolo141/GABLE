// Personalización por empresa: marca (colores y logo) y preferencias del producto.
// Los colores se aplican cambiando las variables CSS del tema, así toda la app (y el portal
// del propietario) toma la marca sin tocar cada componente.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { WORK_PACKAGES, type WorkPackage } from './workTemplates'
import type { ProjectType } from './types'

export type BlockKey = 'progreso' | 'decisiones' | 'pagos' | 'semana'
export const BLOCKS: { key: BlockKey; title: string; icon: string; help: string }[] = [
  { key: 'progreso', title: 'Progreso de la reforma', icon: '📈', help: '% de avance, fases y fecha de fin' },
  { key: 'decisiones', title: 'Temas pendientes', icon: '💬', help: 'Temas por estancia con su chat' },
  { key: 'pagos', title: 'Facturas y pagos', icon: '💶', help: 'Plazos, facturas de reforma y presupuesto' },
  { key: 'semana', title: 'Esta semana', icon: '📝', help: 'El resumen semanal del jefe de reforma' },
]

export interface TemplateOverride { key: string; name?: string; label?: string; icon?: string; weeks?: number; tasks?: string[]; enabled?: boolean; custom?: boolean }
export interface PaymentPresetSetting { label: string; rows: { pct: number; concept: string }[] }
export interface OrgSettings {
  logo?: string | null                        // data URL (PNG pequeño)
  welcome?: string | null                     // mensaje para el propietario en su inicio
  owner_blocks?: { key: BlockKey; visible: boolean }[]
  block_titles?: Partial<Record<BlockKey, string>>
  work_templates?: TemplateOverride[]
  payment_presets?: PaymentPresetSetting[]
  default_payment_method?: string
}
export interface Branding {
  org_name?: string | null
  brand_color?: string | null
  accent_color?: string | null
  logo?: string | null
  owner_blocks?: OrgSettings['owner_blocks'] | null
  block_titles?: OrgSettings['block_titles'] | null
  welcome?: string | null
}

const HEX = /^#[0-9a-f]{6}$/i
const mix = (c: string, other: string, pct: number) => `color-mix(in oklab, ${c} ${pct}%, ${other})`

/** Aplica los colores de la marca al tema (o vuelve a los de Gable si no hay). */
export function applyBrand(brand?: string | null, accent?: string | null) {
  const root = document.documentElement.style
  const set = (k: string, v: string | null) => (v ? root.setProperty(k, v) : root.removeProperty(k))
  const b = brand && HEX.test(brand) ? brand : null
  const a = accent && HEX.test(accent) ? accent : null
  set('--color-gable-900', b && mix(b, 'black', 72))
  set('--color-gable-800', b)
  set('--color-gable-700', b && mix(b, 'white', 82))
  set('--color-gable-100', b && mix(b, 'white', 14))
  set('--color-gable-50', b && mix(b, 'white', 6))
  set('--color-clay-600', a && mix(a, 'black', 85))
  set('--color-clay-500', a)
  set('--color-clay-100', a && mix(a, 'white', 18))
}

/** Bloques del inicio del propietario en el orden y con la visibilidad elegidos. */
export function ownerBlocks(b?: Pick<Branding, 'owner_blocks' | 'block_titles'> | null) {
  const saved = (b?.owner_blocks ?? []).filter((x) => BLOCKS.some((k) => k.key === x.key))
  const order = [...saved, ...BLOCKS.filter((k) => !saved.some((s) => s.key === k.key)).map((k) => ({ key: k.key, visible: k.key !== 'semana' }))]
  return order.map((x) => ({ ...BLOCKS.find((k) => k.key === x.key)!, visible: x.visible, title: b?.block_titles?.[x.key]?.trim() || BLOCKS.find((k) => k.key === x.key)!.title }))
}

/** Plantillas de trabajos de la empresa: las de Gable con sus cambios, más las propias. */
export function orgTemplates(s?: OrgSettings | null): WorkPackage[] {
  const over = s?.work_templates ?? []
  const base = WORK_PACKAGES.map((w) => {
    const o = over.find((x) => x.key === w.key)
    return o ? { ...w, ...(o.name ? { name: o.name } : {}), ...(o.label ? { label: o.label } : {}), ...(o.icon ? { icon: o.icon } : {}), ...(o.weeks ? { weeks: o.weeks } : {}), ...(o.tasks ? { tasks: o.tasks } : {}), enabled: o.enabled !== false } : { ...w, enabled: true }
  })
  const ALL: ProjectType[] = ['reforma', 'rehabilitacion', 'obra_nueva', 'otra']
  const custom = over.filter((o) => o.custom && o.name).map((o) => ({
    key: o.key, icon: o.icon || '🧰', name: o.name!, label: o.label || o.name!, weeks: o.weeks || 2, tasks: o.tasks ?? [], types: ALL, enabled: o.enabled !== false,
  }))
  return [...base, ...custom].filter((w) => w.enabled)
}

const cache = new Map<string, Branding | null>()
/** Marca de la reforma (también para el propietario, que no es de la empresa). */
export function useProjectBranding(projectId: string | undefined, apply = false) {
  const [b, setB] = useState<Branding | null>(() => (projectId ? cache.get(projectId) ?? null : null))
  useEffect(() => {
    if (!projectId) return
    let alive = true
    void supabase.rpc('project_branding', { p_project: projectId }).then(({ data }) => {
      cache.set(projectId, (data as Branding) ?? null)
      if (alive) setB((data as Branding) ?? null)
    })
    return () => { alive = false }
  }, [projectId])
  useEffect(() => { if (apply) applyBrand(b?.brand_color, b?.accent_color) }, [apply, b?.brand_color, b?.accent_color])
  return b
}
/** Para refrescar la marca tras guardar la personalización. */
export const clearBrandingCache = () => cache.clear()

/** Reduce una imagen a un PNG pequeño (máx. 256 px) en data URL para guardarla como logo. */
export async function logoDataUrl(file: File, max = 256): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url })
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k) || max; c.height = Math.round(img.height * k) || max
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  } finally { URL.revokeObjectURL(url) }
}
