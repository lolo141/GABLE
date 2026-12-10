import { useClientBudget } from '../pro/budget/data'
import { InvoiceList, useInvoices } from '../comms/Invoices'
import { useProjectPeople } from '../lib/profiles'
import { defaultState, matchState, StateTabs, topicState, type StateFilter } from '../comms/status'
import { groupByZone, useZones, ZoneHeader } from '../comms/zones'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { paymentState, ROLE_SHORT, usePayments } from '../comms/data'
import { TopicBubble, TopicConversation, useLastComments } from '../comms/Topic'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { parse, phaseState, stateLabel } from '../components/PhaseTimeline'
import { formatDate, formatEUR, formatPct } from '../lib/format'
import { Avatar } from '../components/ui'
import { mediaUrl } from '../lib/media'
import type { Person } from '../lib/profiles'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Issue, Milestone, MilestoneTask, Project } from '../lib/types'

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

export function Widget({ title, action, children, className = '', delay = 0 }: { title: string; action?: ReactNode; children: ReactNode; className?: string; delay?: number }) {
  return (
    <section style={{ animationDelay: `${delay}ms` }} className={`animate-rise flex min-w-0 flex-col rounded-3xl bg-white p-5 shadow-sm ring-1 ring-sand-200 transition hover:shadow-md sm:p-6 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {action}
      </div>
      <div className="mt-4 min-h-0 flex-1">{children}</div>
    </section>
  )
}

// ---------------------------------------------------------------- Progreso
export function ProgressWidget({ project, milestones, progress, tasks = {} }: { project: Project; milestones: Milestone[]; progress: number | null; tasks?: Record<string, MilestoneTask[]> }) {
  const today = todayTs()
  const [openMs, setOpenMs] = useState<string | null>(null)
  const shown = useCountUp(progress ?? 0)
  const ms = [...milestones].sort((a, b) => a.sort - b.sort || a.start_date.localeCompare(b.start_date))
  const start = ms.length ? Math.min(...ms.map((m) => parse(m.start_date))) : null
  const end = project.planned_end_date ? parse(project.planned_end_date) : ms.length ? Math.max(...ms.map((m) => parse(m.end_date))) : null
  const total = start && end ? Math.round((end - start) / DAY) + 1 : null
  const day = start && total ? Math.max(0, Math.min(total, Math.round((today - start) / DAY) + 1)) : null
  const pct = progress ?? 0
  const timePct = total && day ? (day / total) * 100 : null
  return (
    <Widget title="Progreso de la obra" delay={0}>
      <div className="flex items-end justify-between gap-3">
        <p className="font-display text-5xl font-semibold leading-none tabular">{progress === null ? '—' : formatPct(Math.round(shown))}</p>
        <p className="text-right text-sm text-gable-700">
          Fin estimado<br /><strong className="text-gable-900">{formatDate(project.planned_end_date)}</strong>
        </p>
      </div>
      <div className="relative mt-4 h-4 rounded-full bg-sand-200">
        <div className="animate-grow h-4 rounded-full bg-clay-500" style={{ width: `${pct}%` }} />
        {timePct !== null && <div className="absolute -inset-y-1 w-0.5 rounded bg-gable-900" style={{ left: `${timePct}%` }} title="Hoy" />}
      </div>
      {day !== null && total && (
        <p className="mt-2 text-sm text-gable-700">Obra hecha {formatPct(Math.round(pct))} · tiempo transcurrido: día {day} de {total}</p>
      )}

      <ol className="mt-5 space-y-3.5">
        {ms.map((m, i) => {
          const st = phaseState(m, today)
          const p = Number(m.progress_pct)
          const ts = tasks[m.id] ?? []
          const done = ts.filter((t) => t.done_at).length
          return (
            <li key={m.id} className="animate-rise grid grid-cols-[1.5rem_1fr] gap-x-2" style={{ animationDelay: `${i * 50}ms` }}>
              <span className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${st === 'hecha' ? 'bg-gable-700 text-white' : st === 'pendiente' ? 'bg-sand-100 text-gable-700 ring-1 ring-sand-200' : st === 'retraso' ? 'bg-clay-500 text-white' : 'bg-gable-100 text-gable-800'}`}>
                {st === 'hecha' ? '✓' : i + 1}
              </span>
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={`truncate font-medium ${st === 'pendiente' ? 'text-gable-700' : ''}`}>{m.name}</p>
                  <p className="tabular shrink-0 text-sm font-semibold">{formatPct(p)}</p>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-sand-200"><div className={`animate-grow h-1.5 rounded-full ${st === 'retraso' ? 'bg-clay-500' : 'bg-gable-700'}`} style={{ width: `${p}%` }} /></div>
                <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-gable-700">
                  <span>{formatDate(m.start_date, 'short')} – {formatDate(m.end_date, 'short')} ·</span>
                  <span className={st === 'retraso' ? 'font-medium text-clay-600' : ''}>{stateLabel[st]}</span>
                  {ts.length > 0 && <button className="ml-1 rounded-full bg-sand-100 px-2 py-0.5 font-medium text-gable-800 hover:bg-sand-200" onClick={() => setOpenMs(openMs === m.id ? null : m.id)}>
                    {done}/{ts.length} hitos {openMs === m.id ? '▴' : '▾'}</button>}
                </p>
                {openMs === m.id && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {ts.map((t, k) => (
                      <li key={t.id} className={`animate-pop rounded-full px-2.5 py-1 text-xs ${t.done_at ? 'bg-gable-700 text-white' : 'bg-white text-gable-700 ring-1 ring-sand-200'}`} style={{ animationDelay: `${k * 40}ms` }}>
                        {t.done_at ? '✓ ' : ''}{t.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
        {ms.length === 0 && <li className="text-gable-700">El equipo aún no ha publicado el plan de la obra.</li>}
      </ol>
    </Widget>
  )
}

// ---------------------------------------------------------------- Decisiones y conversaciones
export function DecisionsWidget({ projectId, projectName, topics, people, onChanged }: {
  projectId: string; projectName: string; topics: Issue[]; people: Record<string, Person>; onChanged: () => void
}) {
  const me = useAuth().session?.user.id
  const info = useLastComments(projectId, [topics])
  const [openId, setOpenId] = useState<string | null>(null)
  const pendingAll = topics.filter((d) => topicState(d.status) === 'pendiente').length
  const team = Object.values(people).filter((p) => p.role === 'director' || p.role === 'jefe_obra')
  const { zones } = useZones(projectId)
  const [zoneFilter, setZoneFilter] = useState<string | null>(null)
  const [state, setState] = useState<StateFilter | null>(null)
  const st = state ?? defaultState(topics)
  const rank = (d: Issue) => ({ pendiente: 0, en_marcha: 1, cerrado: 2 })[topicState(d.status)] * 10 + (d.kind === 'decision' ? 0 : 1)
  const visible = topics.filter(matchState(st)).sort((x, y) => rank(x) - rank(y) || (x.due_date ?? '9999').localeCompare(y.due_date ?? '9999'))
  const groups = groupByZone(visible, zones)
  const shown = zoneFilter ? groups.filter((g) => g.key === zoneFilter) : groups

  const item = (d: Issue) => (
    <li key={d.id}>
      <button className="block w-full" onClick={() => setOpenId(openId === d.id ? null : d.id)} aria-expanded={openId === d.id}>
        <TopicBubble issue={d} people={people} info={info[d.id]} me={me} active={openId === d.id} owner />
      </button>
      {openId === d.id && (
        <div className="mt-2 sm:ml-11">
          <TopicConversation projectId={projectId} projectName={projectName} issue={d} people={people} maxHeight="max-h-96" onChanged={onChanged} />
        </div>
      )}
    </li>
  )
  const chip = (key: string | null, label: string, n?: number) => (
    <button key={key ?? 'all'} onClick={() => setZoneFilter(key)} aria-pressed={zoneFilter === key}
      className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-medium transition ${zoneFilter === key ? 'bg-gable-800 text-white' : 'bg-white text-gable-800 ring-1 ring-sand-200 hover:bg-sand-50'}`}>
      {label}{n != null && <span className="ml-1 opacity-70">{n}</span>}
    </button>
  )

  return (
    <Widget delay={80} title="Decisiones y conversaciones" action={<span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${pendingAll ? 'bg-clay-500 text-white' : 'bg-emerald-100 text-emerald-800'}`}>{pendingAll ? `${pendingAll} pendiente${pendingAll > 1 ? 's' : ''}` : 'Todo al día ✓'}</span>}>
      {team.length > 0 && <p className="-mt-2 mb-3 text-sm text-gable-700">Por estancias. Cada tema tiene su chat con {team.map((p) => `${p.name.split(' ')[0]} (${ROLE_SHORT[p.role].toLowerCase()})`).join(' y ')}.</p>}
      {topics.length > 0 && <div className="mb-3"><StateTabs items={topics} value={st} onChange={(v) => { setState(v); setZoneFilter(null) }} owner /></div>}
      {groups.length > 1 && (
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrar por estancia">
          {chip(null, 'Todas')}
          {groups.map((g) => chip(g.key, `${g.icon} ${g.name}`, g.items.length))}
        </div>
      )}
      {visible.length === 0 && (
        <p className="rounded-2xl bg-gable-50 p-4 text-gable-800">
          {st === 'pendiente' ? 'No tienes nada pendiente. Cuando el equipo necesite que elijas algo, aparecerá aquí.' : st === 'en_marcha' ? 'No hay ninguna conversación en marcha.' : st === 'cerrado' ? 'Todavía no se ha cerrado ningún tema.' : 'Aún no hay temas.'}
        </p>
      )}
      <div className="space-y-5">
        {shown.map((g) => {
          const pending = g.items.filter((d) => d.status === 'abierta').length
          return (
            <section key={g.key} className="animate-rise rounded-3xl bg-sand-50/70 p-3 ring-1 ring-sand-200/70">
              <ZoneHeader group={g} extra={pending > 0 ? <span className="ml-auto text-xs font-semibold text-clay-600">{pending} pendiente{pending > 1 ? 's' : ''}</span> : undefined} />
              <ul className="mt-3 space-y-3">{g.items.map(item)}</ul>
            </section>
          )
        })}
      </div>
    </Widget>
  )
}

// ---------------------------------------------------------------- Pagos
export function PaymentsWidget({ projectId }: { projectId: string }) {
  const { payments, summary } = usePayments(projectId, true)
  const [all, setAll] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const budget = useClientBudget(projectId)
  const { invoices, summary: inv, reload: reloadInvoices } = useInvoices(projectId, true)
  const people = useProjectPeople(projectId)
  const [showBudget, setShowBudget] = useState(false)
  const [showPaidInvoices, setShowPaidInvoices] = useState(false)
  if (!payments) return <Widget title="Pagos y facturas"><p className="text-gable-700">Cargando…</p></Widget>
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
    <Widget delay={160} title="Pagos y facturas" action={inv && inv.pending_count > 0
      ? <span className="whitespace-nowrap rounded-full bg-clay-500 px-2.5 py-0.5 text-sm font-semibold text-white">{inv.pending_count} por abonar</span>
      : <span className="text-sm text-gable-700">IVA incluido</span>}>
      {invoices && invoices.length > 0 && (
        <div className="mb-4 rounded-3xl bg-sand-50/70 p-3 ring-1 ring-sand-200/70">
          <div className="mb-2 flex items-baseline gap-2">
            <h3 className="font-semibold">🧾 Facturas de obra</h3>
            {inv && Number(inv.pending_total) > 0 && <span className="ml-auto text-sm font-semibold text-clay-600">Por abonar: {formatEUR(inv.pending_total)}</span>}
          </div>
          <InvoiceList invoices={showPaidInvoices ? invoices : invoices.filter((i) => !i.paid_at)} people={people} owner compact onChanged={() => void reloadInvoices()} />
          {invoices.some((i) => i.paid_at) && (
            <button className="mt-2 text-sm text-gable-700 underline" onClick={() => setShowPaidInvoices(!showPaidInvoices)}>
              {showPaidInvoices ? 'Ocultar pagadas' : `Ver pagadas (${invoices.filter((i) => i.paid_at).length})`}
            </button>
          )}
        </div>
      )}
      {payments.length === 0 ? <p className="text-gable-700">Cuando el equipo publique el calendario de pagos, lo verás aquí con sus facturas.</p> : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-gable-50 p-3"><p className="text-xs text-gable-700">Pagado</p><p className="tabular mt-0.5 text-[13px] font-semibold sm:text-base">{formatEUR(summary?.paid)}</p></div>
            <div className="rounded-2xl bg-sand-100 p-3"><p className="text-xs text-gable-700">Pendiente</p><p className="tabular mt-0.5 text-[13px] font-semibold sm:text-base">{formatEUR(summary?.pending)}</p></div>
            <div className={`rounded-2xl p-3 ${Number(summary?.overdue) > 0 ? 'bg-clay-100' : 'bg-sand-100'}`}>
              <p className="text-xs text-gable-700">{Number(summary?.overdue) > 0 ? 'Vencido' : 'Próximo pago'}</p>
              <p className="tabular mt-0.5 text-[13px] font-semibold sm:text-base">{Number(summary?.overdue) > 0 ? formatEUR(summary?.overdue) : formatDate(summary?.next_due_date, 'short')}</p>
            </div>
          </div>
          <div className="mt-3 h-2.5 rounded-full bg-sand-200"><div className="animate-grow h-2.5 rounded-full bg-gable-700" style={{ width: `${paidPct}%` }} /></div>
          <p className="mt-1 text-xs text-gable-700">Has pagado el {formatPct(Math.round(paidPct))} de {formatEUR(summary?.contract_total)}</p>

          <ul className="mt-4 space-y-2">
            {list.map((p, k) => {
              const st = paymentState(p)
              return (
                <li key={p.id} style={{ animationDelay: `${k * 50}ms` }} className={`animate-rise flex items-start gap-3 rounded-2xl px-3 py-2.5 ${st === 'pagado' ? 'bg-gable-50' : st === 'vencido' ? 'bg-clay-100' : 'bg-sand-50 ring-1 ring-sand-200'}`}>
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${st === 'pagado' ? 'bg-gable-700' : st === 'vencido' ? 'bg-clay-500' : 'bg-sand-200 ring-1 ring-gable-700/30'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium leading-snug">{p.concept}</span>
                    <span className={`block text-xs ${st === 'vencido' ? 'font-medium text-clay-600' : 'text-gable-700'}`}>
                      {st === 'pagado' ? `Pagado el ${formatDate(p.paid_at, 'short')}` : st === 'vencido' ? `Venció el ${formatDate(p.due_date, 'short')}` : `Vence el ${formatDate(p.due_date, 'short')}`}
                      {p.invoice_number && ` · Factura ${p.invoice_number}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="tabular text-sm font-semibold">{formatEUR(p.total)}</span>
                    {p.invoice_path && <button className="rounded-md px-2 py-0.5 text-xs font-medium text-gable-800 ring-1 ring-sand-200" onClick={() => void openInvoice(p.invoice_path!)}>Ver factura</button>}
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
        <div className="mt-4 border-t border-sand-200 pt-3">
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

export function WeekWidget({ projectId, milestones, people }: { projectId: string; milestones: Milestone[]; people: Record<string, Person> }) {
  const [offset, setOffset] = useState(0)
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const { from, to } = weekBounds(offset)
  useEffect(() => {
    void supabase.from('chat_messages').select('*').eq('project_id', projectId).is('deleted_at', null).order('created_at')
      .then(({ data }) => setMsgs((data as ChatMessage[]) ?? []))
  }, [projectId])
  const inWeek = (msgs ?? []).filter((m) => { const t = new Date(m.created_at); return t >= from && t < to })
  const feed = inWeek.filter((m) => m.photo_path || m.kind === 'hito' || m.kind === 'sistema')
  const msById = new Map(milestones.map((m) => [m.id, m]))
  const fromISO = from.toLocaleDateString('sv-SE'); const toISO = new Date(to.getTime() - DAY).toLocaleDateString('sv-SE')
  const activePhases = milestones.filter((m) => m.start_date <= toISO && m.end_date >= fromISO)
  const label = offset === 0 ? 'Esta semana' : offset === -1 ? 'Semana pasada' : `Semana del ${shortDay.format(from)}`

  return (
    <Widget delay={240} title={label} action={
      <span className="flex items-center gap-1">
        <button aria-label="Semana anterior" className="h-9 w-9 rounded-full ring-1 ring-sand-200" onClick={() => setOffset(offset - 1)}>‹</button>
        <button aria-label="Semana siguiente" disabled={offset >= 0} className="h-9 w-9 rounded-full ring-1 ring-sand-200 disabled:opacity-30" onClick={() => setOffset(offset + 1)}>›</button>
      </span>}>
      <p className="-mt-2 text-sm text-gable-700">{shortDay.format(from)} – {shortDay.format(new Date(to.getTime() - DAY))}</p>
      <ul className="mt-3 max-h-[28rem] space-y-2.5 overflow-y-auto pr-1">
        {[...feed].reverse().map((m, k) => {
          const who = m.author_id ? people[m.author_id] : null
          const day = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric' }).format(new Date(m.created_at))
          if (m.kind === 'sistema') return (
            <li key={m.id} className="animate-pop flex justify-center" style={{ animationDelay: `${k * 40}ms` }}>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-center text-xs font-medium text-emerald-800">✓ {m.body} · {day}</span>
            </li>
          )
          const ms = m.milestone_id ? msById.get(m.milestone_id) : null
          return (
            <li key={m.id} className="bubble-in-l flex items-end gap-2" style={{ animationDelay: `${k * 50}ms` }}>
              <Avatar name={who?.name ?? '?'} size={28} />
              <div className="min-w-0 max-w-[88%] rounded-2xl rounded-bl-sm bg-sand-100 p-2 text-sm">
                {m.photo_path && <MediaImage path={m.photo_path} className="mb-1 max-h-52 w-full rounded-xl" onClick={setLightbox} />}
                {ms && <p className="px-1 font-semibold">{ms.name} · <span className="tabular">{formatPct(ms.progress_pct)}</span></p>}
                {m.body && <p className="px-1 text-gable-800">{m.body}</p>}
                <p className="px-1 pt-0.5 text-[11px] text-gable-700">{who?.name.split(' ')[0] ?? ''} · {day}</p>
              </div>
            </li>
          )
        })}
        {feed.length === 0 && <li className="rounded-2xl bg-sand-100 p-4 text-sm text-gable-700">Sin novedades esta semana.</li>}
      </ul>
      {activePhases.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {activePhases.map((m) => (
            <span key={m.id} className="rounded-full bg-gable-50 px-3 py-1 text-xs font-medium text-gable-800">{m.name} · {formatPct(m.progress_pct)}</span>
          ))}
        </div>
      )}
      <Link to="chat" className="mt-4 inline-block text-sm font-medium underline">Ver todo en el chat</Link>
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </Widget>
  )
}
