import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Composer } from '../comms/Composer'
import { formatTime, paymentState, ROLE_SHORT, usePayments } from '../comms/data'
import { Linkified } from '../comms/Linkified'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { parse, phaseState, stateLabel } from '../components/PhaseTimeline'
import { formatDate, formatEUR, formatPct } from '../lib/format'
import { mediaUrl, uploadMedia } from '../lib/media'
import type { Person } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Issue, IssueComment, Milestone, Project } from '../lib/types'

const todayTs = () => parse(new Date().toLocaleDateString('sv-SE'))
const DAY = 86400000

export function Widget({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-2xl bg-white p-5 ring-1 ring-sand-200 sm:p-6 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {action}
      </div>
      <div className="mt-4 min-h-0 flex-1">{children}</div>
    </section>
  )
}

// ---------------------------------------------------------------- Progreso
export function ProgressWidget({ project, milestones, progress }: { project: Project; milestones: Milestone[]; progress: number | null }) {
  const today = todayTs()
  const ms = [...milestones].sort((a, b) => a.sort - b.sort || a.start_date.localeCompare(b.start_date))
  const start = ms.length ? Math.min(...ms.map((m) => parse(m.start_date))) : null
  const end = project.planned_end_date ? parse(project.planned_end_date) : ms.length ? Math.max(...ms.map((m) => parse(m.end_date))) : null
  const total = start && end ? Math.round((end - start) / DAY) + 1 : null
  const day = start && total ? Math.max(0, Math.min(total, Math.round((today - start) / DAY) + 1)) : null
  const pct = progress ?? 0
  const timePct = total && day ? (day / total) * 100 : null
  return (
    <Widget title="Progreso de la obra">
      <div className="flex items-end justify-between gap-3">
        <p className="font-display text-5xl font-semibold leading-none tabular">{progress === null ? '—' : formatPct(Math.round(pct))}</p>
        <p className="text-right text-sm text-gable-700">
          Fin estimado<br /><strong className="text-gable-900">{formatDate(project.planned_end_date)}</strong>
        </p>
      </div>
      <div className="relative mt-4 h-4 rounded-full bg-sand-200">
        <div className="h-4 rounded-full bg-clay-500" style={{ width: `${pct}%` }} />
        {timePct !== null && <div className="absolute -inset-y-1 w-0.5 rounded bg-gable-900" style={{ left: `${timePct}%` }} title="Hoy" />}
      </div>
      {day !== null && total && (
        <p className="mt-2 text-sm text-gable-700">Obra hecha {formatPct(Math.round(pct))} · tiempo transcurrido: día {day} de {total}</p>
      )}

      <ol className="mt-5 space-y-3.5">
        {ms.map((m, i) => {
          const st = phaseState(m, today)
          const p = Number(m.progress_pct)
          return (
            <li key={m.id} className="grid grid-cols-[1.5rem_1fr] gap-x-2">
              <span className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${st === 'hecha' ? 'bg-gable-700 text-white' : st === 'pendiente' ? 'bg-sand-100 text-gable-700 ring-1 ring-sand-200' : st === 'retraso' ? 'bg-clay-500 text-white' : 'bg-gable-100 text-gable-800'}`}>
                {st === 'hecha' ? '✓' : i + 1}
              </span>
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={`truncate font-medium ${st === 'pendiente' ? 'text-gable-700' : ''}`}>{m.name}</p>
                  <p className="tabular shrink-0 text-sm font-semibold">{formatPct(p)}</p>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-sand-200"><div className={`h-1.5 rounded-full ${st === 'retraso' ? 'bg-clay-500' : 'bg-gable-700'}`} style={{ width: `${p}%` }} /></div>
                <p className="mt-1 text-xs text-gable-700">
                  {formatDate(m.start_date, 'short')} – {formatDate(m.end_date, 'short')} · <span className={st === 'retraso' ? 'font-medium text-clay-600' : ''}>{stateLabel[st]}</span>
                </p>
              </div>
            </li>
          )
        })}
        {ms.length === 0 && <li className="text-gable-700">El equipo aún no ha publicado el plan de la obra.</li>}
      </ol>
    </Widget>
  )
}

// ---------------------------------------------------------------- Decisiones
export function DecisionsWidget({ projectId, decisions, people, onChanged }: {
  projectId: string; decisions: Issue[]; people: Record<string, Person>; onChanged: () => void
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [showDone, setShowDone] = useState(false)
  const pending = decisions.filter((d) => d.status === 'abierta' || d.status === 'en_curso')
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
  const done = decisions.filter((d) => !pending.includes(d))
  const team = Object.values(people).filter((p) => p.role === 'director' || p.role === 'jefe_obra')
  return (
    <Widget title="Tus decisiones" action={<span className="text-sm font-medium text-clay-600">{pending.length ? `${pending.length} pendiente${pending.length > 1 ? 's' : ''}` : 'Todo al día ✓'}</span>}>
      {team.length > 0 && <p className="-mt-2 mb-3 text-sm text-gable-700">Las hablas con {team.map((p) => `${p.name.split(' ')[0]} (${ROLE_SHORT[p.role].toLowerCase()})`).join(' y ')}.</p>}
      <ul className="space-y-2">
        {pending.map((d) => (
          <DecisionTask key={d.id} projectId={projectId} issue={d} people={people} open={openId === d.id}
            onToggle={() => setOpenId(openId === d.id ? null : d.id)} onChanged={onChanged} />
        ))}
        {pending.length === 0 && <li className="rounded-xl bg-gable-50 p-4 text-gable-800">No tienes nada pendiente. Cuando el equipo necesite que elijas algo, aparecerá aquí.</li>}
      </ul>
      {done.length > 0 && (
        <div className="mt-4 border-t border-sand-200 pt-3">
          <button className="text-sm text-gable-700 underline" onClick={() => setShowDone(!showDone)}>{showDone ? 'Ocultar' : 'Ver'} decisiones tomadas ({done.length})</button>
          {showDone && (
            <ul className="mt-2 space-y-1.5">
              {done.map((d) => (
                <li key={d.id}>
                  <Link to={`temas/${d.id}`} className="flex items-center gap-3 text-gable-700">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gable-700 text-xs text-white">✓</span>
                    <span className="line-through decoration-gable-700/40">{d.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Widget>
  )
}

function DecisionTask({ projectId, issue, people, open, onToggle, onChanged }: {
  projectId: string; issue: Issue; people: Record<string, Person>; open: boolean; onToggle: () => void; onChanged: () => void
}) {
  const me = useAuth().session?.user.id
  const [comments, setComments] = useState<IssueComment[]>([])
  const [lightbox, setLightbox] = useState<string | null>(null)
  const load = useCallback(async () => {
    const { data } = await supabase.from('issue_comments').select('*').eq('issue_id', issue.id).order('created_at')
    setComments((data as IssueComment[]) ?? [])
  }, [issue.id])
  useEffect(() => { void load() }, [load])
  useProjectChanges('issue_comments', open ? projectId : undefined, () => void load())

  async function send(text: string, file: File | null) {
    const photo_path = file ? (await uploadMedia(projectId, `issues/${issue.id}`, file)).path : null
    const { error } = await supabase.from('issue_comments').insert({ issue_id: issue.id, project_id: projectId, author_id: me, body: text || null, photo_path })
    if (error) return false
    await load(); onChanged()
    return true
  }
  const last = comments[comments.length - 1]
  const iAnsweredLast = last?.author_id === me
  const iGaveOk = comments.some((c) => c.author_id === me && c.body?.startsWith('✅'))

  return (
    <li className={`rounded-xl ring-1 transition ${open ? 'ring-gable-700' : 'ring-sand-200'}`}>
      <button className="flex w-full items-center gap-3 p-3 text-left" onClick={onToggle} aria-expanded={open}>
        <span className={`h-6 w-6 shrink-0 rounded-full border-2 ${iGaveOk ? 'border-gable-700 bg-gable-100' : 'border-clay-500'}`} aria-hidden />
        {issue.photo_path && <MediaImage path={issue.photo_path} className="h-11 w-11 shrink-0 rounded-lg" />}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">{issue.title}</span>
          <span className="block text-xs text-gable-700">
            {iGaveOk ? 'Has dado tu OK · falta que el equipo lo confirme' : iAnsweredLast ? 'Esperando respuesta del equipo' : 'Te toca responder'}
            {issue.due_date && ` · antes del ${formatDate(issue.due_date, 'short')}`}
            {` · 💬 ${comments.length}`}
          </span>
        </span>
        <span className="text-gable-700">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="border-t border-sand-200">
          {issue.description && <p className="px-4 pt-3 text-[15px] text-gable-800"><Linkified text={issue.description} /></p>}
          {issue.photo_path && <MediaImage path={issue.photo_path} className="mx-4 mt-3 max-h-56 rounded-lg" onClick={setLightbox} />}
          <div className="chat-bg mt-3 max-h-72 space-y-1.5 overflow-y-auto px-3 py-3">
            {comments.map((c) => {
              const mine = c.author_id === me
              const a = people[c.author_id]
              return (
                <div key={c.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-xl px-2.5 py-1.5 text-sm shadow-sm ${mine ? 'rounded-tr-sm bg-[#DCF1E4]' : 'rounded-tl-sm bg-white'}`}>
                    {!mine && a && <p className="text-[11px] font-semibold text-gable-700">{a.name.split(' ')[0]} · {ROLE_SHORT[a.role]}</p>}
                    {c.photo_path && <MediaImage path={c.photo_path} className="mb-1 max-h-48 w-full min-w-40 rounded-lg" onClick={setLightbox} />}
                    {c.body && <Linkified text={c.body} className="block" />}
                    <span className="float-right ml-2 mt-0.5 text-[10px] text-gable-700/60">{formatTime(c.created_at)}</span>
                  </div>
                </div>
              )
            })}
            {comments.length === 0 && <p className="text-center text-sm text-gable-700">Escribe tu opinión o sube una foto.</p>}
          </div>
          {!iGaveOk && (
            <div className="flex gap-2 px-3 pt-2">
              <button className="min-h-10 rounded-lg bg-gable-800 px-3 text-sm font-medium text-white" onClick={() => void send('✅ Doy mi OK. Adelante con esta opción.', null)}>✅ Doy mi OK</button>
              <Link to={`temas/${issue.id}`} className="flex min-h-10 items-center px-2 text-sm text-gable-700 underline">Abrir en grande</Link>
            </div>
          )}
          <Composer onSend={send} placeholder="Escribe al equipo sobre este tema" />
        </div>
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </li>
  )
}

// ---------------------------------------------------------------- Pagos
export function PaymentsWidget({ projectId }: { projectId: string }) {
  const { payments, summary } = usePayments(projectId, true)
  const [all, setAll] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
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
    <Widget title="Pagos y facturas" action={<span className="text-sm text-gable-700">IVA incluido</span>}>
      {payments.length === 0 ? <p className="text-gable-700">Cuando el equipo publique el calendario de pagos, lo verás aquí con sus facturas.</p> : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-gable-50 p-3"><p className="text-xs text-gable-700">Pagado</p><p className="tabular mt-0.5 text-[13px] font-semibold sm:text-base">{formatEUR(summary?.paid)}</p></div>
            <div className="rounded-xl bg-sand-100 p-3"><p className="text-xs text-gable-700">Pendiente</p><p className="tabular mt-0.5 text-[13px] font-semibold sm:text-base">{formatEUR(summary?.pending)}</p></div>
            <div className={`rounded-xl p-3 ${Number(summary?.overdue) > 0 ? 'bg-clay-100' : 'bg-sand-100'}`}>
              <p className="text-xs text-gable-700">{Number(summary?.overdue) > 0 ? 'Vencido' : 'Próximo pago'}</p>
              <p className="tabular mt-0.5 text-[13px] font-semibold sm:text-base">{Number(summary?.overdue) > 0 ? formatEUR(summary?.overdue) : formatDate(summary?.next_due_date, 'short')}</p>
            </div>
          </div>
          <div className="mt-3 h-2.5 rounded-full bg-sand-200"><div className="h-2.5 rounded-full bg-gable-700" style={{ width: `${paidPct}%` }} /></div>
          <p className="mt-1 text-xs text-gable-700">Has pagado el {formatPct(Math.round(paidPct))} de {formatEUR(summary?.contract_total)}</p>

          <ul className="mt-4 divide-y divide-sand-200">
            {list.map((p) => {
              const st = paymentState(p)
              return (
                <li key={p.id} className="flex items-start gap-3 py-2.5">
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
  const photos = inWeek.filter((m) => m.photo_path)
  const updates = inWeek.filter((m) => m.kind === 'hito' && m.milestone_id)
  const msById = new Map(milestones.map((m) => [m.id, m]))
  const fromISO = from.toLocaleDateString('sv-SE'); const toISO = new Date(to.getTime() - DAY).toLocaleDateString('sv-SE')
  const activePhases = milestones.filter((m) => m.start_date <= toISO && m.end_date >= fromISO)
  const label = offset === 0 ? 'Esta semana' : offset === -1 ? 'Semana pasada' : `Semana del ${shortDay.format(from)}`

  return (
    <Widget title={label} action={
      <span className="flex items-center gap-1">
        <button aria-label="Semana anterior" className="h-9 w-9 rounded-full ring-1 ring-sand-200" onClick={() => setOffset(offset - 1)}>‹</button>
        <button aria-label="Semana siguiente" disabled={offset >= 0} className="h-9 w-9 rounded-full ring-1 ring-sand-200 disabled:opacity-30" onClick={() => setOffset(offset + 1)}>›</button>
      </span>}>
      <p className="-mt-2 text-sm text-gable-700">{shortDay.format(from)} – {shortDay.format(new Date(to.getTime() - DAY))}</p>
      {photos.length > 0 ? (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {photos.slice(0, 6).map((m) => (
            <div key={m.id} className="relative">
              <MediaImage path={m.photo_path!} className="aspect-square w-full rounded-lg" onClick={setLightbox} />
              <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/55 px-1.5 text-[10px] text-white">{new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(new Date(m.created_at))}</span>
            </div>
          ))}
        </div>
      ) : <p className="mt-3 rounded-xl bg-sand-100 p-4 text-sm text-gable-700">Sin fotos esta semana.</p>}
      {photos.length > 0 && photos[photos.length - 1].body && <p className="mt-2 text-sm text-gable-800">“{photos[photos.length - 1].body}”</p>}

      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-gable-700/70">Avances</h3>
      <ul className="mt-2 space-y-2">
        {updates.map((u) => {
          const m = msById.get(u.milestone_id!)
          const who = u.author_id ? people[u.author_id]?.name.split(' ')[0] : null
          return m ? (
            <li key={u.id} className="text-sm">
              <span className="font-medium">{m.name}</span> · <span className="tabular font-semibold">{formatPct(m.progress_pct)}</span>
              {u.body && <span className="block text-gable-700">{who ? `${who}: ` : ''}{u.body}</span>}
            </li>
          ) : null
        })}
        {activePhases.filter((m) => !updates.some((u) => u.milestone_id === m.id)).map((m) => (
          <li key={m.id} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{m.name}</span>
            <span className="h-1.5 w-16 rounded-full bg-sand-200"><span className="block h-1.5 rounded-full bg-gable-700" style={{ width: `${Number(m.progress_pct)}%` }} /></span>
            <span className="tabular w-12 text-right font-semibold">{formatPct(m.progress_pct)}</span>
          </li>
        ))}
        {updates.length === 0 && activePhases.length === 0 && <li className="text-sm text-gable-700">No hubo trabajos programados.</li>}
      </ul>
      <Link to="chat" className="mt-4 inline-block text-sm font-medium underline">Ver todo en el chat</Link>
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </Widget>
  )
}
