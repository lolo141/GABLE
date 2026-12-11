import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { Alert, Button, Card } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import { planPhases } from '../lib/workTemplates'
import { orgTemplates } from '../lib/branding'
import { useAuth } from '../auth/AuthProvider'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>
const todayISO = () => new Date().toLocaleDateString('sv-SE')

/**
 * Asistente para montar el plan de reforma: se marca qué se va a hacer en la casa y Gable
 * crea las fases con sus hitos y fechas. Después el jefe de reforma va marcando los hitos.
 */
export default function PlanWizard() {
  const { project, canEdit, reload } = useOutletContext<Ctx>()
  const p = project!
  const navigate = useNavigate()
  const { orgs } = useAuth()
  const WORK_PACKAGES = orgTemplates((orgs.find((o) => o.org_id === p.org_id) ?? orgs[0])?.organizations.settings)
  const available = WORK_PACKAGES.filter((w) => w.types.includes(p.type))
  const [sel, setSel] = useState<Record<string, { weeks: number; tasks: string[] }>>(() =>
    Object.fromEntries(available.filter((w) => w.preselect?.includes(p.type)).map((w) => [w.key, { weeks: w.weeks, tasks: [...w.tasks] }])))
  const [start, setStart] = useState(p.start_date ?? todayISO())
  const [open, setOpen] = useState<string | null>(null)
  const [newTask, setNewTask] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => planPhases(Object.entries(sel).map(([key, v]) => ({ key, ...v })), start, WORK_PACKAGES), [sel, start])
  const end = plan.length ? plan.reduce((a, x) => (x.end > a ? x.end : a), plan[0].end) : null
  const toggle = (key: string) => {
    const w = WORK_PACKAGES.find((x) => x.key === key)!
    const next = { ...sel }
    if (next[key]) delete next[key]; else next[key] = { weeks: w.weeks, tasks: [...w.tasks] }
    setSel(next)
  }

  async function create() {
    setBusy(true); setError(null)
    try {
      const { data: existing } = await supabase.from('milestones').select('sort').eq('project_id', p.id).is('deleted_at', null)
      const base = ((existing as { sort: number }[]) ?? []).length
      for (const [i, ph] of plan.entries()) {
        const id = crypto.randomUUID()
        const { error } = await supabase.from('milestones').insert({
          id, project_id: p.id, name: ph.pkg.name, start_date: ph.start, end_date: ph.end, weight: ph.weeks, sort: base + i, client_visible: true, progress_pct: 0,
        })
        if (error) throw new Error(error.message)
        if (ph.tasks.length) {
          const { error: e2 } = await supabase.from('milestone_tasks').insert(ph.tasks.map((name, k) => ({ milestone_id: id, project_id: p.id, name, sort: k })))
          if (e2) throw new Error(e2.message)
        }
      }
      await supabase.from('projects').update({
        start_date: p.start_date ?? start, planned_end_date: end, current_phase: plan[0]?.pkg.name ?? null,
        next_milestone: plan[1]?.pkg.name ?? null, next_milestone_date: plan[1]?.start ?? null,
      }).eq('id', p.id)
      await reload()
      navigate(`/app/obras/${p.id}`)
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }

  if (!canEdit) return <Alert>Solo la dirección y el jefe de reforma pueden montar el plan.</Alert>

  return (
    <div className="space-y-5">
      <Card className="bg-gable-800 text-white ring-gable-800">
        <p className="text-xs uppercase tracking-widest text-white/60">Paso 2 de 2 · Plan de reforma</p>
        <h2 className="mt-1 font-display text-2xl font-semibold">¿Qué se va a hacer en la casa?</h2>
        <p className="mt-1 text-white/80">Marca los trabajos. Gable crea las fases con sus hitos y fechas; luego el jefe de reforma va marcando los hitos y el avance se calcula solo.</p>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {available.map((w) => {
          const on = !!sel[w.key]
          return (
            <button key={w.key} onClick={() => toggle(w.key)} aria-pressed={on}
              className={`animate-pop relative flex min-h-24 flex-col items-start gap-1 rounded-2xl p-3 text-left ring-2 transition active:scale-[.97] ${on ? 'bg-gable-50 ring-gable-700' : 'bg-white ring-sand-200 hover:ring-gable-700/40'}`}>
              <span className="text-2xl">{w.icon}</span>
              <span className="font-semibold leading-tight">{w.label}</span>
              <span className="text-xs text-gable-700">{w.tasks.length} hitos · {sel[w.key]?.weeks ?? w.weeks} sem.</span>
              <span className={`absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-sm ${on ? 'bg-gable-700 text-white' : 'ring-2 ring-sand-200'}`}>{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-semibold">Así queda el plan</h3>
            <p className="text-sm text-gable-700">{plan.length} fases · {plan.reduce((a, x) => a + x.tasks.length, 0)} hitos{end && ` · termina el ${formatDate(end)}`}</p>
          </div>
          <label className="text-sm">Empieza el <input type="date" value={start} onChange={(e) => setStart(e.target.value || todayISO())} className="ml-1 rounded-lg border border-sand-200 px-2 py-1.5" /></label>
        </div>
        <ol className="mt-4 space-y-2">
          {plan.map((ph, i) => (
            <li key={ph.pkg.key} className="rounded-xl ring-1 ring-sand-200">
              <div className="flex flex-wrap items-center gap-3 p-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gable-100 text-sm font-semibold text-gable-800">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{ph.pkg.icon} {ph.pkg.name}</span>
                  <span className="block text-xs text-gable-700">{formatDate(ph.start, 'short')} – {formatDate(ph.end, 'short')} · {ph.tasks.length} hitos</span>
                </span>
                <span className="flex items-center gap-1 text-sm">
                  <button className="h-8 w-8 rounded-full ring-1 ring-sand-200" aria-label="Menos semanas" onClick={() => setSel({ ...sel, [ph.pkg.key]: { ...sel[ph.pkg.key], weeks: Math.max(1, ph.weeks - 1) } })}>−</button>
                  <span className="w-14 text-center tabular">{ph.weeks} sem.</span>
                  <button className="h-8 w-8 rounded-full ring-1 ring-sand-200" aria-label="Más semanas" onClick={() => setSel({ ...sel, [ph.pkg.key]: { ...sel[ph.pkg.key], weeks: ph.weeks + 1 } })}>+</button>
                </span>
                <button className="text-sm underline" onClick={() => setOpen(open === ph.pkg.key ? null : ph.pkg.key)}>{open === ph.pkg.key ? 'Cerrar' : 'Hitos'}</button>
              </div>
              {open === ph.pkg.key && (
                <div className="border-t border-sand-200 p-3">
                  <ul className="flex flex-wrap gap-2">
                    {ph.tasks.map((t) => (
                      <li key={t} className="flex items-center gap-1 rounded-full bg-sand-100 py-1 pl-3 pr-1 text-sm">
                        {t}
                        <button aria-label={`Quitar ${t}`} className="h-6 w-6 rounded-full hover:bg-sand-200" onClick={() => setSel({ ...sel, [ph.pkg.key]: { ...sel[ph.pkg.key], tasks: ph.tasks.filter((x) => x !== t) } })}>×</button>
                      </li>
                    ))}
                  </ul>
                  <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newTask.trim()) return; setSel({ ...sel, [ph.pkg.key]: { ...sel[ph.pkg.key], tasks: [...ph.tasks, newTask.trim()] } }); setNewTask('') }}>
                    <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Añadir hito…" className="min-h-10 flex-1 rounded-lg border border-sand-200 px-3" />
                    <Button type="submit" variant="secondary">Añadir</Button>
                  </form>
                </div>
              )}
            </li>
          ))}
          {plan.length === 0 && <li className="text-gable-700">Marca al menos un trabajo.</li>}
        </ol>
        {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate(`/app/obras/${p.id}`)}>Hacerlo más tarde</Button>
          <Button size="lg" disabled={busy || plan.length === 0} onClick={() => void create()}>{busy ? 'Creando plan…' : `Crear plan con ${plan.length} fases`}</Button>
        </div>
      </Card>
    </div>
  )
}
