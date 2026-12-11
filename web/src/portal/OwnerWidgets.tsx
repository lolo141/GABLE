import { createPortal } from 'react-dom'
import { useClientBudget } from '../pro/budget/data'
import { InvoiceList, UploadInvoiceDialog, useInvoices } from '../comms/Invoices'
import { NewThread } from '../comms/Threads'
import { supabase } from '../lib/supabase'
import { useProjectPeople } from '../lib/profiles'
import { STATE_STYLE, stateLabel as topicLabel, topicState, type StateFilter } from '../comms/status'
import { groupByZone, useZones } from '../comms/zones'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { KIND_LABEL, paymentState, ROLE_SHORT, usePayments } from '../comms/data'
import { TopicConversation, useLastComments } from '../comms/Topic'
import { mondayISO, summaryPoints, useWeekly } from '../comms/weekly'
import { Lightbox } from '../components/MediaImage'
import { parse, phaseState, stateLabel } from '../components/PhaseTimeline'
import { formatDate, formatEUR, formatPct } from '../lib/format'
import { Avatar } from '../components/ui'
import { mediaUrl } from '../lib/media'
import type { Person } from '../lib/profiles'
import type { Issue, Milestone, MilestoneTask, Project } from '../lib/types'

/** Cuenta animada de 0 al valor (para el % de avance). */
function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); return }
    let raf = 0; const t0 = performance.now(); const from = 0
    const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(from + (target - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

const todayTs = () => parse(new Date().toLocaleDateString('sv-SE'))
const DAY = 86400000

export type WidgetTone = 'progreso' | 'decisiones' | 'pagos' | 'semana'
/** Cada bloque tiene su color para distinguirlo de un vistazo: franja arriba, cabecera teñida e icono. */
const TONE: Record<WidgetTone, { bar: string; head: string; icon: string; emoji: string }> = {
  progreso: { bar: 'bg-emerald-500', head: 'bg-emerald-50/80', icon: 'bg-emerald-100 text-emerald-800', emoji: '📈' },
  decisiones: { bar: 'bg-clay-500', head: 'bg-clay-100/40', icon: 'bg-clay-100 text-clay-600', emoji: '💬' },
  pagos: { bar: 'bg-sky-500', head: 'bg-sky-50/80', icon: 'bg-sky-100 text-sky-800', emoji: '💶' },
  semana: { bar: 'bg-amber-400', head: 'bg-amber-50/80', icon: 'bg-amber-100 text-amber-800', emoji: '📷' },
}

export function Widget({ title, action, children, className = '', bodyClassName = '', delay = 0, tone }: { title: string; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; delay?: number; tone?: WidgetTone }) {
  const t = tone ? TONE[tone] : null
  return (
    <section style={{ animationDelay: `${delay}ms` }} className={`animate-rise flex max-h-[70dvh] min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-sand-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] lg:h-full lg:max-h-none ${className}`}>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-sand-100 px-4 py-3 sm:px-5">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gable-900">
          {t && <span className={`h-2 w-2 shrink-0 rounded-full ${t.bar}`} aria-hidden />}
          <span className="min-w-0 truncate">{title}</span>
        </h2>
        <div className="text-xs">{action}</div>
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3 text-sm sm:px-5 ${bodyClassName}`}>{children}</div>
    </section>
  )
}

/** Separador con título dentro de un bloque. */
function SubHead({ children, extra, first }: { children: ReactNode; extra?: ReactNode; first?: boolean }) {
  return (
    <div className={`flex items-baseline gap-2 ${first ? '' : 'mt-4 border-t border-sand-100 pt-3'}`}>
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gable-700/80">{children}</h3>
      {extra && <span className="ml-auto">{extra}</span>}
    </div>
  )
}

// ---------------------------------------------------------------- Progreso
export function ProgressWidget({ project, milestones, progress, tasks = {}, title = 'Progreso de la reforma', staff = false }: { project: Project; milestones: Milestone[]; progress: number | null; tasks?: Record<string, MilestoneTask[]>; title?: string; staff?: boolean }) {
  const today = todayTs()
  const [phase, setPhase] = useState<string | null>(null)
  const shown = useCountUp(progress ?? 0)
  const ms = [...milestones].sort((a, b) => a.sort - b.sort || a.start_date.localeCompare(b.start_date))
  const start = ms.length ? Math.min(...ms.map((m) => parse(m.start_date))) : null
  const end = project.planned_end_date ? parse(project.planned_end_date) : ms.length ? Math.max(...ms.map((m) => parse(m.end_date))) : null
  const total = start && end ? Math.round((end - start) / DAY) + 1 : null
  const day = start && total ? Math.max(0, Math.min(total, Math.round((today - start) / DAY) + 1)) : null
  const pct = progress ?? 0
  const timePct = total && day ? (day / total) * 100 : null
  return (
    <Widget title={title} delay={0} tone="progreso" className="lg:!h-auto" bodyClassName="!overflow-x-auto"
      action={<span className="flex items-center gap-3 whitespace-nowrap text-gable-700">{staff && ms.length > 0 && <button onClick={() => setPhase((ms.find((m) => Number(m.progress_pct) < 100) ?? ms[ms.length - 1]).id)} className="rounded-lg bg-gable-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-gable-900">✓ Confirmar hitos</button>}<span><span className="hidden sm:inline">Fin estimado </span><span className="sm:hidden">Fin </span><strong className="font-semibold text-gable-900">{formatDate(project.planned_end_date, 'short')}</strong></span></span>}>
      {/* Resumen: % hecho frente al tiempo transcurrido */}
      <div className="flex items-center gap-5">
        <p className="text-3xl font-semibold leading-none tracking-tight tabular">{progress === null ? '—' : formatPct(Math.round(shown))}</p>
        <div className="min-w-0 flex-1">
          <div className="relative h-2 rounded-full bg-sand-200">
            <div className="animate-grow h-2 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
            {timePct !== null && <div className="absolute -inset-y-1 w-0.5 rounded bg-gable-900" style={{ left: `${timePct}%` }} title="Hoy" />}
          </div>
          {day !== null && total && <p className="mt-1.5 text-xs text-gable-700">Reforma hecha {formatPct(Math.round(pct))} · día {day} de {total}</p>}
        </div>
      </div>

      {/* Fases en horizontal, una columna cada una */}
      {ms.length > 0 ? (
        <ol className="mt-4 grid gap-x-4 gap-y-3 border-t border-sand-100 pt-4 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
          {ms.map((m, i) => {
            const st = phaseState(m, today)
            const p = Number(m.progress_pct)
            const ts = tasks[m.id] ?? []
            const done = ts.filter((t) => t.done_at).length
            return (
              <li key={m.id} className={`animate-rise min-w-0 ${staff ? '-m-1.5 cursor-pointer rounded-lg p-1.5 transition hover:bg-sand-50' : ''}`} style={{ animationDelay: `${i * 50}ms` }}
                title={staff ? 'Confirmar hitos de esta fase' : ts.map((t) => `${t.done_at ? '✓' : '·'} ${t.name}`).join('\n') || undefined}
                {...(staff ? { role: 'button', tabIndex: 0, onClick: () => setPhase(m.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') setPhase(m.id) } } : {})}>
                <div className="flex items-center gap-1.5">
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${st === 'hecha' ? 'bg-gable-700 text-white' : st === 'retraso' ? 'bg-clay-500 text-white' : st === 'pendiente' ? 'bg-sand-100 text-gable-700' : 'bg-emerald-100 text-emerald-800'}`}>{st === 'hecha' ? '✓' : i + 1}</span>
                  <p className={`truncate text-xs font-medium ${st === 'pendiente' ? 'text-gable-700' : 'text-gable-900'}`}>{m.name}</p>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-sand-200"><div className={`animate-grow h-1 rounded-full ${st === 'retraso' ? 'bg-clay-500' : 'bg-emerald-600'}`} style={{ width: `${p}%` }} /></div>
                <p className="mt-1 flex items-center justify-between gap-1 text-[11px] text-gable-700">
                  <span className={`truncate ${st === 'retraso' ? 'font-medium text-clay-600' : ''}`}>{stateLabel[st]}{ts.length > 0 && ` · ${done}/${ts.length} hitos`}</span>
                  <span className="tabular shrink-0 font-semibold text-gable-900">{formatPct(p)}</span>
                </p>
              </li>
            )
          })}
        </ol>
      ) : <p className="mt-3 text-gable-700">El equipo aún no ha publicado el plan de la reforma.</p>}
      {ms.length > 0 && <p className="mt-2 text-[11px] text-gable-700/60">{staff ? 'El progreso avanza cuando confirmas hitos. Toca una fase para confirmarlos.' : 'El progreso avanza cuando el jefe de reforma confirma los hitos de cada fase.'}</p>}
      {phase && (() => { const m = ms.find((x) => x.id === phase); return m ? <PhaseDialog milestone={m} tasks={tasks[m.id] ?? []} onClose={() => setPhase(null)} /> : null })()}
    </Widget>
  )
}

/** La jefa de reforma confirma hitos de una fase: la fase y el % de la reforma se recalculan y se avisa en el chat. */
function PhaseDialog({ milestone, tasks, onClose }: { milestone: Milestone; tasks: MilestoneTask[]; onClose: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const done = tasks.filter((t) => t.done_at).length
  async function toggle(t: MilestoneTask) {
    setBusy(t.id)
    await supabase.from('milestone_tasks').update({ done_at: t.done_at ? null : new Date().toISOString() }).eq('id', t.id)
    setBusy(null)
  }
  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    await supabase.from('milestone_tasks').insert({ milestone_id: milestone.id, project_id: milestone.project_id, name: name.trim(), sort: tasks.length })
    setName('')
  }
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={milestone.name} className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="animate-rise flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start gap-3 border-b border-sand-100 px-5 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-gable-700">Confirmar hitos · {done}/{tasks.length} confirmados · {formatPct(Number(milestone.progress_pct))}</p>
            <h3 className="mt-0.5 text-base font-semibold">{milestone.name}</h3>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl text-gable-700 hover:bg-sand-100">×</button>
        </div>
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-5 py-3">
          {tasks.map((t) => (
            <li key={t.id}>
              <button disabled={busy === t.id} onClick={() => void toggle(t)} aria-pressed={!!t.done_at} title={t.done_at ? 'Toca para deshacer' : 'Confirmar este hito'}
                className={`group flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${t.done_at ? 'bg-emerald-50' : 'ring-1 ring-sand-200 hover:bg-sand-50'}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${t.done_at ? 'bg-emerald-600 text-white' : 'ring-2 ring-sand-200'}`}>{t.done_at ? '✓' : ''}</span>
                <span className={`flex-1 ${t.done_at ? 'text-gable-700' : 'font-medium'}`}>{t.name}</span>
                {t.done_at
                  ? <span className="shrink-0 text-[11px] text-emerald-800"><span className="group-hover:hidden">Confirmado {formatDate(t.done_at, 'short')}</span><span className="hidden group-hover:inline">Deshacer</span></span>
                  : <span className="shrink-0 rounded-md bg-gable-800 px-2 py-0.5 text-[11px] font-semibold text-white">Confirmar</span>}
              </button>
            </li>
          ))}
          {tasks.length === 0 && <li className="text-sm text-gable-700">Esta fase aún no tiene hitos. Añade el primero.</li>}
        </ul>
        <form onSubmit={add} className="flex gap-2 border-t border-sand-100 px-5 py-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuevo hito…" className="min-w-0 flex-1 rounded-lg border border-sand-200 px-3 py-2 text-sm outline-none focus:border-gable-700" />
          <button className="rounded-lg bg-gable-800 px-3 text-sm font-semibold text-white">Añadir</button>
        </form>
      </div>
    </div>,
    document.body,
  )
}

/** Confirmar un tema pendiente: lo cierra la jefa de reforma. */
async function confirmTopic(id: string) {
  await supabase.from('issues').update({ status: 'cerrada' }).eq('id', id)
}

// ---------------------------------------------------------------- Decisiones y conversaciones
/** Bloque compacto: misma altura que «Progreso», lista con scroll dentro y cada tema se despliega en su sitio. */
export function DecisionsWidget({ projectId, projectName, topics, people, onChanged, title = 'Decisiones y conversaciones', staff = false }: {
  projectId: string; projectName: string; topics: Issue[]; people: Record<string, Person>; onChanged: () => void; title?: string; staff?: boolean
}) {
  const me = useAuth().session?.user.id
  const [creating, setCreating] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  const owner = Object.values(people).find((p) => p.role === 'cliente')
  async function confirm(id: string) { setConfirming(id); await confirmTopic(id); setConfirming(null); onChanged() }
  const info = useLastComments(projectId, [topics])
  const [openId, setOpenId] = useState<string | null>(null)
  // Para el propietario solo hay dos estados: pendiente (todo lo abierto) y cerrado.
  const isOpen = (d: Issue) => topicState(d.status) !== 'cerrado'
  const pendingAll = topics.filter(isOpen).length
  const { zones } = useZones(projectId)
  const [state, setState] = useState<StateFilter | null>(null)
  const st: StateFilter = state ?? (pendingAll || !topics.length ? 'pendiente' : 'cerrado')
  const rank = (d: Issue) => (isOpen(d) ? 0 : 20) + (topicState(d.status) === 'pendiente' ? 0 : 5) + (d.kind === 'decision' ? 0 : 1)
  const visible = topics.filter((d) => (st === 'cerrado' ? !isOpen(d) : isOpen(d))).sort((x, y) => rank(x) - rank(y) || (x.due_date ?? '9999').localeCompare(y.due_date ?? '9999'))
  const groups = groupByZone(visible, zones)
  const openTopic = topics.find((t) => t.id === openId) ?? null
  const n = { pendiente: pendingAll, cerrado: topics.length - pendingAll }

  const tab = (v: StateFilter, label: string, count: number) => (
    <button key={v} onClick={() => { setState(v); setOpenId(null) }} aria-pressed={st === v}
      className={`shrink-0 border-b-2 pb-1.5 text-sm transition ${st === v ? 'border-gable-900 font-semibold text-gable-900' : 'border-transparent text-gable-700 hover:text-gable-900'}`}>
      {label} <span className="tabular opacity-60">{count}</span>
    </button>
  )

  const row = (d: Issue) => {
    const open = openId === d.id
    const ts = topicState(d.status) === 'cerrado' ? 'cerrado' as const : 'pendiente' as const
    const last = info[d.id]?.last
    const who = last ? (last.author_id === me ? 'Tú' : people[last.author_id]?.name.split(' ')[0]) : null
    const fresh = ts !== 'cerrado' && last && last.author_id !== me
    return (
      <li key={d.id} className="flex items-center border-b border-sand-100 last:border-0">
        <button className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left transition hover:bg-sand-50 ${open ? 'bg-sand-50' : ''}`} onClick={() => setOpenId(d.id)} aria-haspopup="dialog">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATE_STYLE[ts].dot}`} aria-label={topicLabel(d.kind, ts, true)} />
          <span className="min-w-0 flex-1">
            <span className={`block truncate font-medium ${ts === 'cerrado' ? 'text-gable-700' : 'text-gable-900'}`}>{d.title}</span>
            <span className="block truncate text-xs text-gable-700">
              {topicState(d.status) === 'pendiente' && d.kind === 'decision' ? <span className="font-medium text-clay-600">{staff ? `Esperando a ${owner?.name.split(' ')[0] ?? 'el propietario'}` : 'Te toca decidir'} · </span> : null}
              {last ? <>{who}: {last.body ?? (last.photo_path ? '📷 Foto' : '📎 Adjunto')}</> : ts === 'pendiente' && d.kind === 'decision' ? (d.due_date ? `antes del ${formatDate(d.due_date, 'short')}` : 'Sin mensajes aún') : topicLabel(d.kind, ts, true)}
            </span>
          </span>
          {fresh && <span className="h-2 w-2 shrink-0 rounded-full bg-clay-500" aria-label="Mensaje nuevo" />}
          <span className="shrink-0 text-gable-700/60" aria-hidden>›</span>
        </button>
        {staff && ts !== 'cerrado' && (
          <button disabled={confirming === d.id} onClick={() => void confirm(d.id)} title="Cerrar el tema: pasa a Cerrados"
            aria-label="Cerrar tema" className="mr-2 shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-600 hover:text-white hover:ring-emerald-600 disabled:opacity-50">✓ Cerrar</button>
        )}
      </li>
    )
  }

  return (
    <Widget delay={80} tone="decisiones" title={title} bodyClassName="flex flex-col !overflow-hidden"
      action={<span className="flex items-center gap-3">
        {!pendingAll && <span className="whitespace-nowrap text-xs font-medium text-emerald-700">Todo al día ✓</span>}
        {staff && <button onClick={() => setCreating(true)} className="whitespace-nowrap rounded-lg bg-gable-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-gable-900">+ Nuevo tema</button>}
      </span>}>
      {topics.length > 0 && (
        <div className="-mt-1 flex gap-5 overflow-x-auto border-b border-sand-100" role="group" aria-label="Filtrar por estado">
          {tab('pendiente', 'Pendientes', n.pendiente)}
          {tab('cerrado', 'Cerrados', n.cerrado)}
        </div>
      )}
      <div className="-mr-2 mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2" data-testid="decisions-scroll">
        {visible.length === 0 && (
          <p className="py-6 text-center text-sm text-gable-700">
            {st === 'cerrado' ? 'Aún no se ha cerrado ningún tema.' : 'Nada pendiente. Cuando el equipo necesite que elijas algo, aparecerá aquí.'}
          </p>
        )}
        {groups.map((g) => (
          <section key={g.key} className="mt-3 overflow-hidden rounded-lg border border-sand-200 first:mt-2">
            <h3 className="flex items-center gap-2 border-b border-sand-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gable-700">
              <span aria-hidden>{g.icon}</span>{g.name}
              <span className="ml-auto text-[11px] font-medium normal-case tracking-normal text-gable-700/60">{g.items.length}</span>
            </h3>
            <ul>{g.items.map(row)}</ul>
          </section>
        ))}
        {st !== 'cerrado' && visible.length > 0 && <p className="mt-3 text-[11px] text-gable-700/60">{staff ? 'Tú cierras cada tema cuando queda resuelto y pasa a Cerrados.' : 'El jefe de reforma cierra cada tema cuando queda resuelto y pasa a Cerrados.'}</p>}
      </div>
      {openTopic && <TopicDialog projectId={projectId} projectName={projectName} issue={openTopic} people={people} onClose={() => setOpenId(null)} onChanged={onChanged} onConfirm={staff ? () => { void confirm(openTopic.id).then(() => setOpenId(null)) } : undefined} />}
      {creating && createPortal(<NewThread projectId={projectId} kind="decision" onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); onChanged(); setState('pendiente'); setOpenId(id) }} />, document.body)}
    </Widget>
  )
}

/** Conversación de un tema en una ventana encima: fotos, adjuntos y enlaces. */
function TopicDialog({ projectId, projectName, issue, people, onClose, onChanged, onConfirm }: {
  projectId: string; projectName: string; issue: Issue; people: Record<string, Person>; onClose: () => void; onChanged: () => void; onConfirm?: () => void
}) {
  const ts = topicState(issue.status) === 'cerrado' ? 'cerrado' as const : 'pendiente' as const
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={issue.title} className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="animate-rise flex h-[94dvh] w-full max-w-3xl flex-col rounded-t-3xl bg-white shadow-xl sm:h-[90dvh] sm:rounded-3xl">
        <div className="flex items-start gap-3 border-b border-sand-100 px-5 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-xs font-medium text-gable-700">
              <span className={`h-2 w-2 rounded-full ${STATE_STYLE[ts].dot}`} aria-hidden />
              {KIND_LABEL[issue.kind]} · {topicLabel(issue.kind, ts, true)}
            </p>
            <h3 className="mt-0.5 font-display text-lg font-semibold leading-snug">{issue.title}</h3>
          </div>
          {onConfirm && ts !== 'cerrado' && <button onClick={onConfirm} className="shrink-0 self-center rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">✓ Cerrar tema</button>}
          <button onClick={onClose} aria-label="Cerrar" className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl text-gable-700 hover:bg-sand-100">×</button>
        </div>
        <div className="min-h-0 flex-1 px-3 pb-3 pt-2 sm:px-4">
          <TopicConversation projectId={projectId} projectName={projectName} issue={issue} people={people} maxHeight="h-[calc(94dvh-17rem)] sm:h-[calc(90dvh-16rem)]" onChanged={onChanged} />
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ---------------------------------------------------------------- Pagos
export function PaymentsWidget({ projectId, title = 'Pagos y facturas', staff = false }: { projectId: string; title?: string; staff?: boolean }) {
  const [uploading, setUploading] = useState(false)
  const { payments, summary } = usePayments(projectId, true)
  const [all, setAll] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const budget = useClientBudget(projectId)
  const { invoices, summary: inv, reload: reloadInvoices } = useInvoices(projectId, true)
  const people = useProjectPeople(projectId)
  const [showBudget, setShowBudget] = useState(false)
  const [showPaidInvoices, setShowPaidInvoices] = useState(false)
  if (!payments) return <Widget title={title} tone="pagos"><p className="text-gable-700">Cargando…</p></Widget>
  const contract = Number(summary?.contract_total ?? 0)
  const paidPct = contract ? Math.min(100, (Number(summary?.paid ?? 0) / contract) * 100) : 0
  const firstPending = payments.findIndex((p) => !p.paid_at)
  const list = all ? payments : payments.filter((_, i) => i <= Math.max(firstPending, 0) + 1 && i >= Math.max(0, firstPending - 2))

  async function openInvoice(path: string) {
    const url = await mediaUrl(path)
    if (!url) return
    if (/\.(svg|png|jpe?g|webp)$/i.test(path)) setLightbox(url)
    else window.open(url, '_blank', 'noopener')
  }
  return (
    <Widget delay={160} tone="pagos" title={title} action={<span className="flex items-center gap-3">
      <span className="text-xs text-gable-700/70">IVA incluido</span>
      {staff && <button onClick={() => setUploading(true)} className="whitespace-nowrap rounded-lg bg-gable-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-gable-900">+ Subir factura</button>}
    </span>}>
      {uploading && createPortal(<UploadInvoiceDialog projectId={projectId} onClose={() => setUploading(false)} onDone={() => { setUploading(false); void reloadInvoices() }} />, document.body)}
      {invoices && invoices.length > 0 && (
        <div className="mb-1">
          <SubHead first extra={inv && Number(inv.pending_total) > 0 ? <span className="text-xs font-semibold text-clay-600">Por abonar {formatEUR(inv.pending_total)}</span> : undefined}>Facturas de reforma</SubHead>
          <div className="mt-2" />
          <InvoiceList invoices={showPaidInvoices ? invoices : invoices.filter((i) => !i.paid_at)} people={people} owner={!staff} canConfirm={staff} canRemind={staff} compact onChanged={() => void reloadInvoices()} />
          {invoices.some((i) => i.paid_at) && (
            <button className="mt-2 text-sm text-gable-700 underline" onClick={() => setShowPaidInvoices(!showPaidInvoices)}>
              {showPaidInvoices ? 'Ocultar pagadas' : `Ver pagadas (${invoices.filter((i) => i.paid_at).length})`}
            </button>
          )}
        </div>
      )}
      {payments.length === 0 ? <p className="text-gable-700">Cuando el equipo publique el calendario de pagos, lo verás aquí con sus facturas.</p> : (
        <>
          <SubHead first={!(invoices && invoices.length > 0)}>Plazos del contrato</SubHead>
          <div className="mt-2 grid grid-cols-3 divide-x divide-sand-200">
            <div className="pr-3"><p className="text-xs text-gable-700">Pagado</p><p className="tabular mt-0.5 font-semibold">{formatEUR(summary?.paid)}</p></div>
            <div className="px-3"><p className="text-xs text-gable-700">Pendiente</p><p className="tabular mt-0.5 font-semibold">{formatEUR(summary?.pending)}</p></div>
            <div className="pl-3">
              <p className={`text-xs ${Number(summary?.overdue) > 0 ? 'text-clay-600' : 'text-gable-700'}`}>{Number(summary?.overdue) > 0 ? 'Vencido' : 'Próximo pago'}</p>
              <p className="tabular mt-0.5 font-semibold">{Number(summary?.overdue) > 0 ? formatEUR(summary?.overdue) : formatDate(summary?.next_due_date, 'short')}</p>
            </div>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-sand-200"><div className="animate-grow h-1.5 rounded-full bg-sky-500" style={{ width: `${paidPct}%` }} /></div>
          <p className="mt-1 text-xs text-gable-700">{staff ? 'Ha pagado' : 'Has pagado'} el {formatPct(Math.round(paidPct))} de {formatEUR(summary?.contract_total)}</p>

          <ul className="mt-3">
            {list.map((p, k) => {
              const st = paymentState(p)
              return (
                <li key={p.id} style={{ animationDelay: `${k * 50}ms` }} className={`animate-rise flex items-start gap-3 border-b border-sand-100 py-2.5 last:border-0 ${st === 'pagado' ? 'opacity-70' : ''}`}>
                  <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${st === 'pagado' ? 'bg-gable-700' : st === 'vencido' ? 'bg-clay-500' : 'bg-sand-200 ring-1 ring-gable-700/30'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium leading-snug">{p.concept}</span>
                    <span className={`block text-xs ${st === 'vencido' ? 'font-medium text-clay-600' : 'text-gable-700'}`}>
                      {st === 'pagado' ? `Pagado el ${formatDate(p.paid_at, 'short')}` : st === 'vencido' ? `Venció el ${formatDate(p.due_date, 'short')}` : `Vence el ${formatDate(p.due_date, 'short')}`}
                      {p.invoice_number && ` · Factura ${p.invoice_number}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="tabular text-sm font-semibold">{formatEUR(p.total)}</span>
                    {p.invoice_path && <button className="text-xs font-medium text-gable-800 underline-offset-2 hover:underline" onClick={() => void openInvoice(p.invoice_path!)}>Ver factura</button>}
                  </span>
                </li>
              )
            })}
          </ul>
          {payments.length > list.length || all ? (
            <button className="mt-2 text-sm text-gable-700 underline" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver los ${payments.length} pagos`}</button>
          ) : null}
        </>
      )}
      {budget && budget.length > 0 && (
        <div className="mt-5 border-t border-sand-200 pt-4">
          <button className="flex w-full items-center gap-2 text-left text-sm font-medium text-gable-800" onClick={() => setShowBudget(!showBudget)} aria-expanded={showBudget}>
            <span aria-hidden>📊</span><span className="flex-1">Presupuesto por capítulos</span>
            <span className={`transition ${showBudget ? 'rotate-90' : ''}`} aria-hidden>▸</span>
          </button>
          {showBudget && (() => {
            const max = Math.max(...budget.map((b) => Number(b.total_with_vat)))
            const sum = budget.reduce((a, b) => a + Number(b.total_with_vat), 0)
            return (
              <ul className="mt-3 space-y-2">
                {budget.map((b, k) => (
                  <li key={b.code + k} style={{ animationDelay: `${k * 35}ms` }} className="animate-rise">
                    <div className="flex items-baseline gap-2 text-sm"><span className="min-w-0 flex-1 truncate">{b.title}</span><span className="tabular font-medium">{formatEUR(b.total_with_vat)}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-sand-100"><div className="animate-grow h-1.5 rounded-full bg-gable-700/70" style={{ width: `${(Number(b.total_with_vat) / max) * 100}%` }} /></div>
                  </li>
                ))}
                <li className="flex items-baseline gap-2 border-t border-sand-200 pt-2 text-sm font-semibold"><span className="flex-1">Total con IVA ({formatPct(Number(budget[0].vat_pct))})</span><span className="tabular">{formatEUR(sum)}</span></li>
              </ul>
            )
          })()}
        </div>
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </Widget>
  )
}

// ---------------------------------------------------------------- Esta semana
function weekBounds(offset: number) {
  const d = new Date(); d.setHours(0, 0, 0, 0)
  const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7)
  const next = new Date(monday); next.setDate(monday.getDate() + 7)
  return { from: monday, to: next }
}
const shortDay = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

export function WeekWidget({ projectId, people, title = 'Esta semana' }: { projectId: string; milestones?: Milestone[]; people: Record<string, Person>; title?: string }) {
  const [offset, setOffset] = useState(0)
  const { from, to } = weekBounds(offset)
  const { update } = useWeekly(projectId, mondayISO(offset))
  const label = offset === 0 ? title : offset === -1 ? 'Semana pasada' : `Semana del ${shortDay.format(from)}`
  const author = update?.created_by ? people[update.created_by] : null
  const jefe = Object.values(people).find((p) => p.role === 'jefe_obra')
  const points = update ? summaryPoints(update.summary) : []

  return (
    <Widget delay={240} tone="semana" title={label} action={
      <span className="flex items-center gap-1">
        <button aria-label="Semana anterior" className="h-9 w-9 rounded-full bg-white ring-1 ring-sand-200" onClick={() => setOffset(offset - 1)}>‹</button>
        <button aria-label="Semana siguiente" disabled={offset >= 0} className="h-9 w-9 rounded-full bg-white ring-1 ring-sand-200 disabled:opacity-30" onClick={() => setOffset(offset + 1)}>›</button>
      </span>}>
      <p className="-mt-1 text-sm text-gable-700">{shortDay.format(from)} – {shortDay.format(new Date(to.getTime() - DAY))}</p>
      <SubHead>Resumen de la semana</SubHead>
      {update ? (
        <>
          <ul className="mt-3 space-y-2.5">
            {points.map((p, k) => (
              <li key={k} className="flex gap-3 text-[15px] leading-snug text-gable-900">
                <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-amber-400" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-center gap-2 text-xs text-gable-700">
            <Avatar name={author?.name ?? 'Equipo'} size={24} />
            {author?.name.split(' ')[0] ?? 'El equipo'}{author ? ` · ${ROLE_SHORT[author.role] ?? ''}` : ''} · {formatDate(update.published_at ?? update.updated_at, 'short')}
          </p>
        </>
      ) : update === null && (
        <p className="mt-3 rounded-2xl bg-sand-50 p-4 text-sm text-gable-700">
          {offset === 0 ? `${jefe ? jefe.name.split(' ')[0] : 'El jefe de reforma'} publicará aquí el resumen de la semana el domingo o el lunes.` : 'Esa semana no hubo resumen.'}
        </p>
      )}
      <Link to="chat" className="mt-5 inline-block text-sm font-medium underline">Ver todo en el chat</Link>
    </Widget>
  )
}
