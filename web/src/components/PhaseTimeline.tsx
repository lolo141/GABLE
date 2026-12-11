import { useState, type FormEvent } from 'react'
import { formatDate, formatPct } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Milestone } from '../lib/types'
import { Alert, Button, Field, Input } from './ui'

const DAY = 86400000
export const parse = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getTime() }
const todayISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` }
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Estado de una fase respecto a hoy: para pintar retrasos. */
export function phaseState(m: Milestone, today: number) {
  const pct = Number(m.progress_pct)
  if (pct >= 100) return 'hecha'
  const s = parse(m.start_date), e = parse(m.end_date)
  if (today < s) return 'pendiente'
  const expected = Math.min(100, ((today - s) / Math.max(DAY, e - s + DAY)) * 100)
  if (today > e || pct + 15 < expected) return 'retraso'
  return 'en_curso'
}
export const stateLabel = { hecha: 'Terminada', pendiente: 'Por empezar', retraso: 'Va con retraso', en_curso: 'En marcha' }
const barColor = { hecha: 'bg-gable-700', pendiente: 'bg-sand-200', retraso: 'bg-clay-500', en_curso: 'bg-gable-700' }

export function PhaseTimeline({ milestones, projectId, editable, onChange, variant = 'pro' }: {
  milestones: Milestone[]; projectId: string; editable?: boolean; onChange?: () => void; variant?: 'pro' | 'client'
}) {
  const [editing, setEditing] = useState<Milestone | 'new' | null>(null)
  const today = parse(todayISO())
  const ms = [...milestones].sort((a, b) => a.sort - b.sort || a.start_date.localeCompare(b.start_date))
  if (!ms.length && !editable) return null
  const start = ms.length ? Math.min(...ms.map((m) => parse(m.start_date))) : today
  const end = ms.length ? Math.max(...ms.map((m) => parse(m.end_date))) + DAY : today + 30 * DAY
  const span = Math.max(DAY, end - start)
  const x = (t: number) => `${Math.max(0, Math.min(100, ((t - start) / span) * 100))}%`
  const months: number[] = []
  for (let d = new Date(new Date(start).getFullYear(), new Date(start).getMonth() + 1, 1).getTime(); d < end; d = new Date(new Date(d).getFullYear(), new Date(d).getMonth() + 1, 1).getTime()) months.push(d)
  const totalDays = Math.round(span / DAY)
  const elapsed = Math.max(0, Math.min(totalDays, Math.round((today - start) / DAY)))
  const client = variant === 'client'

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className={client ? 'font-display text-xl font-semibold' : 'font-semibold'}>{client ? 'Plan de la reforma' : 'Plan de reforma por fases'}</h3>
          {ms.length > 0 && (
            <p className="tabular text-sm text-gable-700">
              {formatDate(ms.length ? new Date(start).toISOString().slice(0, 10) : null)} → {formatDate(new Date(end - DAY).toISOString().slice(0, 10))}
              {' · '}{totalDays} días · {today < start ? 'aún no ha empezado' : today >= end ? 'plazo cumplido' : `día ${elapsed} de ${totalDays}`}
            </p>
          )}
        </div>
        {editable && <Button variant="secondary" onClick={() => setEditing('new')}>+ Fase</Button>}
      </div>

      {ms.length > 0 && (
        <div className="mt-4">
          {/* Eje de meses */}
          <div className="relative ml-0 h-5 text-[11px] uppercase tracking-wide text-gable-700/70 sm:ml-[34%]">
            {months.map((m) => <span key={m} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: x(m) }}>{MONTHS[new Date(m).getMonth()]}</span>)}
          </div>
          <ul className="relative space-y-3 sm:space-y-2">
            {ms.map((m) => {
              const st = phaseState(m, today)
              const pct = Number(m.progress_pct)
              return (
                <li key={m.id} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[34%_1fr]">
                  <button type="button" disabled={!editable} onClick={() => setEditing(m)}
                    className="min-w-0 text-left disabled:cursor-default">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate font-medium">{m.name}</span>
                      <span className="tabular ml-auto shrink-0 text-sm font-semibold sm:ml-0">{formatPct(pct)}</span>
                    </span>
                    <span className="tabular block text-xs text-gable-700">
                      {formatDate(m.start_date, 'short')} – {formatDate(m.end_date, 'short')}
                      {' · '}<span className={st === 'retraso' ? 'font-medium text-clay-600' : ''}>{stateLabel[st]}</span>
                      {!m.client_visible && !client && ' · interna'}
                    </span>
                  </button>
                  <div className="relative h-7 rounded-md bg-sand-100">
                    <div className="absolute inset-y-1 rounded bg-sand-200" style={{ left: x(parse(m.start_date)), width: `calc(${x(parse(m.end_date) + DAY)} - ${x(parse(m.start_date))})` }}>
                      <div className={`h-full rounded ${barColor[st]}`} style={{ width: `${pct}%` }} />
                    </div>
                    {today >= start && today < end && <div className="absolute inset-y-0 w-px bg-clay-600" style={{ left: x(today) }} />}
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gable-700">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-gable-700" />Avance</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-sand-200" />Plazo de la fase</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-clay-500" />Con retraso</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-px bg-clay-600" />Hoy</span>
          </div>
        </div>
      )}
      {ms.length === 0 && <p className="mt-3 text-sm text-gable-700">Añade las fases de la reforma con sus fechas para ver el plan y el avance.</p>}
      {editing && <PhaseEditor projectId={projectId} milestone={editing === 'new' ? null : editing} nextSort={ms.length} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange?.() }} />}
    </div>
  )
}

function PhaseEditor({ projectId, milestone, nextSort, onClose, onSaved }: { projectId: string; milestone: Milestone | null; nextSort: number; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: milestone?.name ?? '', start: milestone?.start_date ?? todayISO(), end: milestone?.end_date ?? todayISO(),
    pct: milestone ? String(Number(milestone.progress_pct)) : '0', weight: milestone ? String(Number(milestone.weight)) : '1',
    visible: milestone?.client_visible ?? true,
  })
  const [error, setError] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (f.end < f.start) return setError('La fecha de fin no puede ser anterior a la de inicio.')
    const row = { name: f.name, start_date: f.start, end_date: f.end, progress_pct: Math.max(0, Math.min(100, Number(f.pct) || 0)), weight: Number(f.weight) || 1, client_visible: f.visible }
    const { error } = milestone
      ? await supabase.from('milestones').update(row).eq('id', milestone.id)
      : await supabase.from('milestones').insert({ ...row, project_id: projectId, sort: nextSort })
    if (error) return setError(error.message)
    onSaved()
  }
  async function remove() {
    if (!milestone) return
    await supabase.from('milestones').update({ deleted_at: new Date().toISOString() }).eq('id', milestone.id)
    onSaved()
  }
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <h3 className="text-lg font-semibold">{milestone ? 'Editar fase' : 'Nueva fase'}</h3>
        <Field label="Nombre"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Instalaciones de fontanería" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Inicio"><Input type="date" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
          <Field label="Fin"><Input type="date" required value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        </div>
        <Field label={`Avance: ${f.pct} %`}>
          <input type="range" min={0} max={100} step={5} value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} className="h-11 w-full accent-gable-800" />
        </Field>
        <Field label="Peso en el avance global" hint="Por ejemplo, el importe de la fase o los días de trabajo. Cuanto más pesa, más cuenta en el % total.">
          <Input inputMode="decimal" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} />
        </Field>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-gable-800" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} />Visible para el cliente</label>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-between gap-2">
          {milestone ? <Button type="button" variant="danger" onClick={() => void remove()}>Eliminar</Button> : <span />}
          <div className="flex gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar</Button></div>
        </div>
      </form>
    </div>
  )
}
