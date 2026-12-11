import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card } from '../components/ui'
import { applyBrand, BLOCKS, clearBrandingCache, logoDataUrl, ownerBlocks, type BlockKey, type OrgSettings, type PaymentPresetSetting, type TemplateOverride } from '../lib/branding'
import { PAYMENT_METHODS, PAYMENT_PRESETS } from '../lib/projectSetup'
import { supabase } from '../lib/supabase'
import { WORK_PACKAGES } from '../lib/workTemplates'

const SWATCHES = ['#1F3A36', '#1F4E5F', '#27374D', '#3D2C5E', '#5B2333', '#7A4B1F', '#2F2F2F']
const ACCENTS = ['#D98B4F', '#E0B23F', '#C8553D', '#3A8D6E', '#4A7FC1', '#B04A8A', '#8C8C8C']
const TABS = [
  { key: 'marca', label: '🎨 Marca' },
  { key: 'portal', label: '🏠 Portal del propietario' },
  { key: 'trabajos', label: '🧱 Trabajos y fases' },
  { key: 'pagos', label: '💶 Pagos' },
  { key: 'valores', label: '⚙️ Valores por defecto' },
] as const
type Tab = (typeof TABS)[number]['key']

/** Personalización de la empresa: marca, portal del propietario, plantillas de reforma, pagos y valores por defecto. */
export default function Customize() {
  const { orgs, refresh } = useAuth()
  const admin = orgs.filter((o) => o.role === 'owner' || o.role === 'admin')
  const [orgId, setOrgId] = useState(admin[0]?.org_id ?? '')
  const org = orgs.find((o) => o.org_id === orgId)?.organizations
  const [tab, setTab] = useState<Tab>('marca')
  const [brand, setBrand] = useState('')
  const [accent, setAccent] = useState('')
  const [vat, setVat] = useState('10')
  const [ret, setRet] = useState('5')
  const [s, setS] = useState<OrgSettings>({})
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (!org) return
    setBrand(org.brand_color ?? ''); setAccent(org.accent_color ?? '')
    setVat(String(Number(org.default_vat_pct))); setRet(String(Number(org.default_retention_pct)))
    setS(org.settings ?? {}); setDirty(false)
  }, [org])
  // Vista previa en directo: la app entera toma los colores mientras se eligen.
  useEffect(() => { applyBrand(brand || null, accent || null) }, [brand, accent])
  // Al salir sin guardar, vuelve a los colores guardados.
  const savedColors = useRef<[string | null, string | null]>([null, null])
  savedColors.current = [org?.brand_color ?? null, org?.accent_color ?? null]
  useEffect(() => () => applyBrand(...savedColors.current), [])
  const up = (patch: Partial<OrgSettings>) => { setS({ ...s, ...patch }); setDirty(true) }

  if (!admin.length) return <Alert>Solo quien administra la empresa puede personalizar Gable.</Alert>

  async function save() {
    setError(null)
    const { error } = await supabase.from('organizations').update({
      brand_color: brand || null, accent_color: accent || null,
      default_vat_pct: Number(vat.replace(',', '.')) || 0, default_retention_pct: Number(ret.replace(',', '.')) || 0, settings: s,
    }).eq('id', orgId)
    if (error) return setError(error.message)
    clearBrandingCache(); await refresh(); setDirty(false)
    setSaved('Guardado ✓ · ya se ve en la app y en el portal de tus propietarios'); setTimeout(() => setSaved(null), 3000)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/app/organizacion" className="text-sm text-gable-700 underline">← Empresa</Link>
          <h1 className="mt-1 font-display text-3xl font-semibold">Personalizar Gable</h1>
          <p className="text-gable-700">Todo lo que cambies aquí se aplica a todas las reformas de {org?.name}.</p>
        </div>
        {admin.length > 1 && (
          <select value={orgId} onChange={(e) => setOrgId(e.target.value)} className="min-h-11 rounded-xl border border-sand-200 bg-white px-3">
            {admin.map((o) => <option key={o.org_id} value={o.org_id}>{o.organizations.name}</option>)}
          </select>
        )}
      </div>

      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition ${tab === t.key ? 'bg-gable-800 text-white' : 'bg-white text-gable-800 ring-1 ring-sand-200'}`}>{t.label}</button>
        ))}
      </div>

      {tab === 'marca' && (
        <Card className="space-y-6">
          <div>
            <h2 className="font-semibold">Logo</h2>
            <p className="text-sm text-gable-700">Sale arriba en el portal del propietario, junto al nombre de la empresa.</p>
            <div className="mt-3 flex items-center gap-4">
              <span className="flex h-20 w-32 items-center justify-center rounded-2xl bg-sand-50 ring-1 ring-sand-200">
                {s.logo ? <img src={s.logo} alt="Logo" className="max-h-16 max-w-28 object-contain" /> : <span className="text-xs text-gable-700">Sin logo</span>}
              </span>
              <label className="min-h-11 cursor-pointer rounded-xl bg-gable-800 px-4 py-2.5 text-sm font-semibold text-white">
                Subir logo
                <input type="file" accept="image/*" className="hidden" data-testid="logo-file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) up({ logo: await logoDataUrl(f) }) }} />
              </label>
              {s.logo && <button className="text-sm underline" onClick={() => up({ logo: null })}>Quitar</button>}
            </div>
          </div>
          <ColorPicker label="Color principal" help="Cabeceras, botones y menú." value={brand} onChange={(v) => { setBrand(v); setDirty(true) }} swatches={SWATCHES} fallback="#1F3A36" />
          <ColorPicker label="Color de acento" help="Avisos, pendientes y lo que necesita atención." value={accent} onChange={(v) => { setAccent(v); setDirty(true) }} swatches={ACCENTS} fallback="#D98B4F" />
          <div className="rounded-2xl bg-sand-50 p-4 ring-1 ring-sand-200">
            <p className="text-xs font-semibold uppercase tracking-wider text-gable-700">Vista previa</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-gable-800 px-4 py-2 text-sm font-semibold text-white">Proyecto</span>
              <span className="rounded-full bg-clay-500 px-3 py-1 text-sm font-semibold text-white">2 pendientes</span>
              <span className="rounded-full bg-gable-100 px-3 py-1 text-sm font-medium text-gable-800">En marcha</span>
              <span className="rounded-full bg-clay-100 px-3 py-1 text-sm font-medium text-clay-600">Te toca decidir</span>
            </div>
          </div>
        </Card>
      )}

      {tab === 'portal' && <PortalSettings s={s} up={up} />}
      {tab === 'trabajos' && <TemplateSettings s={s} up={up} />}
      {tab === 'pagos' && <PaymentSettings s={s} up={up} />}

      {tab === 'valores' && (
        <Card className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-medium">IVA por defecto (%)<input inputMode="decimal" value={vat} onChange={(e) => { setVat(e.target.value); setDirty(true) }} className="mt-1 block min-h-11 w-full rounded-xl border border-sand-200 px-3" /></label>
            <label className="block text-sm font-medium">Retención de garantía (%)<input inputMode="decimal" value={ret} onChange={(e) => { setRet(e.target.value); setDirty(true) }} className="mt-1 block min-h-11 w-full rounded-xl border border-sand-200 px-3" /></label>
            <label className="block text-sm font-medium">Forma de pago habitual
              <select value={s.default_payment_method ?? 'transferencia'} onChange={(e) => up({ default_payment_method: e.target.value })} className="mt-1 block min-h-11 w-full rounded-xl border border-sand-200 bg-white px-3">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
              </select>
            </label>
          </div>
          <p className="text-sm text-gable-700">Se usan al crear reformas nuevas; en cada reforma se pueden cambiar.</p>
        </Card>
      )}

      <div className="sticky bottom-20 z-10 flex items-center justify-end gap-3 lg:bottom-4">
        {saved && <p role="status" className="rounded-full bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 shadow-sm">{saved}</p>}
        {error && <Alert tone="error">{error}</Alert>}
        <Button size="lg" disabled={!dirty} onClick={() => void save()}>Guardar cambios</Button>
      </div>
    </div>
  )
}

function ColorPicker({ label, help, value, onChange, swatches, fallback }: { label: string; help: string; value: string; onChange: (v: string) => void; swatches: string[]; fallback: string }) {
  return (
    <div>
      <h2 className="font-semibold">{label}</h2>
      <p className="text-sm text-gable-700">{help}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button onClick={() => onChange('')} aria-pressed={!value} className={`h-10 rounded-full px-3 text-xs font-semibold ring-2 ${!value ? 'ring-gable-900' : 'ring-sand-200'}`}>Gable</button>
        {swatches.map((c) => (
          <button key={c} onClick={() => onChange(c)} aria-label={`Color ${c}`} aria-pressed={value.toLowerCase() === c.toLowerCase()}
            className={`h-10 w-10 rounded-full ring-2 ring-offset-2 ${value.toLowerCase() === c.toLowerCase() ? 'ring-gable-900' : 'ring-transparent'}`} style={{ background: c }} />
        ))}
        <label className="flex h-10 items-center gap-2 rounded-full px-3 text-sm ring-1 ring-sand-200">
          <input type="color" value={value || fallback} onChange={(e) => onChange(e.target.value)} className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0" aria-label={`${label}: elegir otro`} />
          Otro
        </label>
      </div>
    </div>
  )
}

function PortalSettings({ s, up }: { s: OrgSettings; up: (p: Partial<OrgSettings>) => void }) {
  const blocks = ownerBlocks({ owner_blocks: s.owner_blocks, block_titles: s.block_titles })
  const save = (list: { key: BlockKey; visible: boolean }[]) => up({ owner_blocks: list })
  const move = (i: number, d: number) => { const l = blocks.map((b) => ({ key: b.key, visible: b.visible })); const [x] = l.splice(i, 1); l.splice(i + d, 0, x); save(l) }
  return (
    <Card className="space-y-6">
      <div>
        <h2 className="font-semibold">Mensaje de bienvenida</h2>
        <p className="text-sm text-gable-700">Lo ve el propietario arriba de su reforma. Déjalo vacío si no quieres mensaje.</p>
        <textarea rows={3} value={s.welcome ?? ''} onChange={(e) => up({ welcome: e.target.value })} placeholder="Bienvenido a tu reforma. Aquí verás el avance, las decisiones pendientes y los pagos. Para cualquier cosa, escríbenos por el chat."
          className="mt-2 w-full rounded-xl border border-sand-200 p-3" />
      </div>
      <div>
        <h2 className="font-semibold">Bloques del inicio</h2>
        <p className="text-sm text-gable-700">Elige cuáles ve el propietario, en qué orden y cómo se llaman.</p>
        <ol className="mt-3 space-y-2">
          {blocks.map((b, i) => (
            <li key={b.key} className={`flex flex-wrap items-center gap-2 rounded-2xl p-3 ring-1 ${b.visible ? 'bg-white ring-sand-200' : 'bg-sand-50 opacity-70 ring-sand-200'}`}>
              <span className="text-xl" aria-hidden>{b.icon}</span>
              <input aria-label={`Título de ${BLOCKS.find((x) => x.key === b.key)!.title}`} value={s.block_titles?.[b.key] ?? ''} placeholder={BLOCKS.find((x) => x.key === b.key)!.title}
                onChange={(e) => up({ block_titles: { ...s.block_titles, [b.key]: e.target.value } })} className="min-h-10 min-w-0 flex-1 rounded-lg border border-sand-200 px-3 font-medium" />
              <span className="flex items-center gap-1">
                <button aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)} className="h-10 w-10 rounded-full ring-1 ring-sand-200 disabled:opacity-30">↑</button>
                <button aria-label="Bajar" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} className="h-10 w-10 rounded-full ring-1 ring-sand-200 disabled:opacity-30">↓</button>
                <button aria-pressed={b.visible} onClick={() => save(blocks.map((x) => ({ key: x.key, visible: x.key === b.key ? !x.visible : x.visible })))}
                  className={`min-h-10 rounded-full px-3 text-sm font-semibold ${b.visible ? 'bg-gable-800 text-white' : 'bg-white ring-1 ring-sand-200'}`}>{b.visible ? 'Visible' : 'Oculto'}</button>
              </span>
              <p className="w-full pl-8 text-xs text-gable-700">{b.help}</p>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  )
}

function TemplateSettings({ s, up }: { s: OrgSettings; up: (p: Partial<OrgSettings>) => void }) {
  const over = useMemo(() => s.work_templates ?? [], [s.work_templates])
  const [open, setOpen] = useState<string | null>(null)
  const [task, setTask] = useState('')
  const all = [...WORK_PACKAGES.map((w) => ({ ...w, ...over.find((o) => o.key === w.key), custom: false })),
    ...over.filter((o) => o.custom).map((o) => ({ icon: '🧰', label: o.name ?? '', weeks: 2, tasks: [] as string[], ...o, name: o.name ?? '', custom: true }))]
  const patch = (key: string, p: Partial<TemplateOverride>) => {
    const ex = over.find((o) => o.key === key)
    up({ work_templates: ex ? over.map((o) => (o.key === key ? { ...o, ...p } : o)) : [...over, { key, ...p }] })
  }
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-semibold">Trabajos que ofrecéis</h2>
        <p className="text-sm text-gable-700">Son las opciones de «¿Qué se va a hacer?» al crear una reforma. Cada una se convierte en una fase con sus hitos. Cambia nombres, semanas e hitos, oculta las que no hacéis o añade las vuestras.</p>
      </div>
      <ul className="space-y-2">
        {all.map((w) => {
          const on = w.enabled !== false
          return (
            <li key={w.key} className={`rounded-2xl ring-1 ring-sand-200 ${on ? 'bg-white' : 'bg-sand-50 opacity-70'}`}>
              <div className="flex flex-wrap items-center gap-2 p-3">
                <input aria-label="Icono" value={w.icon} onChange={(e) => patch(w.key, { icon: e.target.value.slice(0, 4) })} className="h-10 w-12 rounded-lg border border-sand-200 text-center text-lg" />
                <input aria-label="Nombre de la fase" value={w.name} onChange={(e) => patch(w.key, { name: e.target.value, ...(w.custom ? { label: e.target.value } : {}) })} className="min-h-10 min-w-0 flex-1 rounded-lg border border-sand-200 px-3 font-medium" />
                <span className="flex items-center gap-1 text-sm">
                  <button aria-label="Menos semanas" onClick={() => patch(w.key, { weeks: Math.max(1, w.weeks - 1) })} className="h-9 w-9 rounded-full ring-1 ring-sand-200">−</button>
                  <span className="w-12 text-center tabular">{w.weeks} sem.</span>
                  <button aria-label="Más semanas" onClick={() => patch(w.key, { weeks: w.weeks + 1 })} className="h-9 w-9 rounded-full ring-1 ring-sand-200">+</button>
                </span>
                <button onClick={() => setOpen(open === w.key ? null : w.key)} className="min-h-10 rounded-full px-3 text-sm underline">{w.tasks.length} hitos</button>
                <button aria-pressed={on} onClick={() => patch(w.key, { enabled: !on })} className={`min-h-10 rounded-full px-3 text-sm font-semibold ${on ? 'bg-gable-800 text-white' : 'bg-white ring-1 ring-sand-200'}`}>{on ? 'Se ofrece' : 'Oculto'}</button>
              </div>
              {open === w.key && (
                <div className="border-t border-sand-100 p-3">
                  <ul className="flex flex-wrap gap-2">
                    {w.tasks.map((t) => (
                      <li key={t} className="flex items-center gap-1 rounded-full bg-sand-100 py-1 pl-3 pr-1 text-sm">{t}
                        <button aria-label={`Quitar ${t}`} className="h-6 w-6 rounded-full hover:bg-sand-200" onClick={() => patch(w.key, { tasks: w.tasks.filter((x) => x !== t) })}>×</button>
                      </li>
                    ))}
                  </ul>
                  <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!task.trim()) return; patch(w.key, { tasks: [...w.tasks, task.trim()] }); setTask('') }}>
                    <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Añadir hito…" className="min-h-10 flex-1 rounded-lg border border-sand-200 px-3" />
                    <Button type="submit" variant="secondary">Añadir</Button>
                  </form>
                  {w.custom && <button className="mt-2 text-sm text-clay-600 underline" onClick={() => up({ work_templates: over.filter((o) => o.key !== w.key) })}>Eliminar este trabajo</button>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <Button variant="secondary" onClick={() => { const key = `custom-${crypto.randomUUID().slice(0, 8)}`; up({ work_templates: [...over, { key, custom: true, name: 'Nuevo trabajo', icon: '🧰', weeks: 2, tasks: [] }] }); setOpen(key) }}>+ Añadir trabajo propio</Button>
    </Card>
  )
}

function PaymentSettings({ s, up }: { s: OrgSettings; up: (p: Partial<OrgSettings>) => void }) {
  const presets: PaymentPresetSetting[] = s.payment_presets ?? Object.values(PAYMENT_PRESETS).map((p) => ({ label: p.label, rows: p.rows }))
  const save = (l: PaymentPresetSetting[]) => up({ payment_presets: l })
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-semibold">Calendarios de pago habituales</h2>
        <p className="text-sm text-gable-700">Aparecen como atajos al crear una reforma (si el contrato no trae los suyos).</p>
      </div>
      {presets.map((p, i) => {
        const sum = Math.round(p.rows.reduce((a, r) => a + r.pct, 0) * 100) / 100
        return (
          <div key={i} className="rounded-2xl p-3 ring-1 ring-sand-200">
            <div className="flex items-center gap-2">
              <input aria-label="Nombre del calendario" value={p.label} onChange={(e) => save(presets.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} className="min-h-10 min-w-0 flex-1 rounded-lg border border-sand-200 px-3 font-semibold" />
              <span className={`text-sm font-semibold tabular ${Math.abs(sum - 100) < 0.05 ? 'text-emerald-700' : 'text-clay-600'}`}>{sum.toLocaleString('es-ES')} %</span>
              <button aria-label="Eliminar calendario" onClick={() => save(presets.filter((_, k) => k !== i))} className="h-9 w-9 rounded-full hover:bg-sand-100">×</button>
            </div>
            <ul className="mt-2 space-y-1.5">
              {p.rows.map((r, j) => (
                <li key={j} className="flex items-center gap-2">
                  <input aria-label="Porcentaje" inputMode="decimal" value={String(r.pct)} onChange={(e) => save(presets.map((x, k) => (k === i ? { ...x, rows: x.rows.map((y, m) => (m === j ? { ...y, pct: Number(e.target.value.replace(',', '.')) || 0 } : y)) } : x)))}
                    className="min-h-10 w-16 rounded-lg border border-sand-200 px-2 text-right tabular" />
                  <span className="text-sm">%</span>
                  <input aria-label="Concepto" value={r.concept} onChange={(e) => save(presets.map((x, k) => (k === i ? { ...x, rows: x.rows.map((y, m) => (m === j ? { ...y, concept: e.target.value } : y)) } : x)))}
                    className="min-h-10 min-w-0 flex-1 rounded-lg border border-sand-200 px-2" />
                  <button aria-label="Quitar plazo" onClick={() => save(presets.map((x, k) => (k === i ? { ...x, rows: x.rows.filter((_, m) => m !== j) } : x)))} className="h-9 w-9 rounded-full hover:bg-sand-100">×</button>
                </li>
              ))}
            </ul>
            <button className="mt-2 text-sm font-medium underline" onClick={() => save(presets.map((x, k) => (k === i ? { ...x, rows: [...x.rows, { pct: Math.max(0, 100 - sum), concept: '' }] } : x)))}>+ Añadir plazo</button>
          </div>
        )
      })}
      <Button variant="secondary" onClick={() => save([...presets, { label: 'Nuevo calendario', rows: [{ pct: 100, concept: 'A la entrega de llaves' }] }])}>+ Añadir calendario</Button>
    </Card>
  )
}
