import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { statusLabel, useIssues, useMilestones, useProgress, useTasks } from '../comms/data'
import { NewThread } from '../comms/Threads'
import { UploadInvoiceDialog } from '../comms/Invoices'
import { WeeklyEditor } from '../comms/weekly'
import { useProjectPeople } from '../lib/profiles'
import { MediaImage } from '../components/MediaImage'
import { PhaseTimeline } from '../components/PhaseTimeline'
import { ProgressRing } from '../components/ProgressRing'
import { Badge, Card } from '../components/ui'
import { formatDate, formatPct } from '../lib/format'
import { uploadMedia } from '../lib/media'
import { supabase } from '../lib/supabase'
import type { Milestone, MilestoneTask, Project } from '../lib/types'

const todayISO = () => new Date().toLocaleDateString('sv-SE')
const longToday = () => { const s = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()); return s[0].toUpperCase() + s.slice(1) }
const addDays = (iso: string, n: number) => { const d = new Date(iso); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') }

/**
 * Vista del jefe de reforma, pensada para el móvil a pie de reforma: lo de hoy primero y
 * botones grandes para lo que se hace diez veces al día (foto, incidencia, avance).
 */
export function SiteView({ project }: { project: Project }) {
  const me = useAuth().session?.user.id
  const { milestones, reload } = useMilestones(project.id)
  const progress = useProgress(project.id, [milestones])
  const { issues, reload: reloadIssues } = useIssues(project.id)
  const { tasks, reload: reloadTasks } = useTasks(project.id)
  const [newTask, setNewTask] = useState<Record<string, string>>({})
  const [creating, setCreating] = useState(false)
  const [invoicing, setInvoicing] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const [changed, setChanged] = useState<Set<string>>(new Set())
  const [showPlan, setShowPlan] = useState(false)
  const photo = useRef<HTMLInputElement>(null)
  const people = useProjectPeople(project.id)
  const today = todayISO()

  const say = (msg: string) => { setFlash(msg); setTimeout(() => setFlash(null), 2500) }
  async function sendPhoto(file: File) {
    say('Subiendo foto…')
    try {
      const { path } = await uploadMedia(project.id, 'chat', file)
      const { error } = await supabase.from('chat_messages').insert({ project_id: project.id, author_id: me, kind: 'foto', photo_path: path })
      say(error ? 'No se ha podido enviar la foto.' : 'Foto enviada al chat ✓')
    } catch { say('No se ha podido subir la foto.') }
  }
  async function setPct(m: Milestone, pct: number) {
    const v = Math.max(0, Math.min(100, pct))
    await supabase.from('milestones').update({ progress_pct: v }).eq('id', m.id)
    setChanged(new Set(changed).add(m.id))
    await reload()
  }
  async function toggleTask(t: MilestoneTask) {
    await supabase.from('milestone_tasks').update({ done_at: t.done_at ? null : new Date().toISOString() }).eq('id', t.id)
    await Promise.all([reloadTasks(), reload()])
    if (!t.done_at) say(`Hito completado ✓ · avisado en el chat`)
  }
  async function addTask(m: Milestone) {
    const name = (newTask[m.id] ?? '').trim()
    if (!name) return
    await supabase.from('milestone_tasks').insert({ milestone_id: m.id, project_id: project.id, name, sort: (tasks[m.id]?.length ?? 0) })
    setNewTask({ ...newTask, [m.id]: '' })
    await Promise.all([reloadTasks(), reload()])
  }
  async function share(m: Milestone) {
    const { error } = await supabase.from('chat_messages').insert({ project_id: project.id, author_id: me, kind: 'hito', milestone_id: m.id })
    const next = new Set(changed); next.delete(m.id); setChanged(next)
    say(error ? 'No se ha podido compartir.' : 'Avance compartido en el chat ✓')
  }

  const ms = milestones ?? []
  const active = ms.filter((m) => Number(m.progress_pct) < 100 && m.start_date <= today)
  const upcoming = ms.filter((m) => m.start_date > today && m.start_date <= addDays(today, 21))
  const open = (issues ?? []).filter((i) => i.status === 'abierta' || i.status === 'en_curso')
  const waitingOwner = open.filter((i) => i.kind === 'decision' && i.client_visible)
  const incidents = open.filter((i) => i.kind === 'incidencia')

  const action = 'flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center font-semibold shadow-sm active:scale-[.98]'
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 rounded-2xl bg-gable-800 p-4 text-white">
        <div className="rounded-full bg-sand-50 p-1"><ProgressRing value={progress} size={84} /></div>
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-white/60">Hoy en reforma</p>
          <p className="font-display text-xl font-semibold">{longToday()}</p>
          <p className="text-sm text-white/75">{active.length} fase{active.length === 1 ? '' : 's'} en marcha · {incidents.length} incidencia{incidents.length === 1 ? '' : 's'} abierta{incidents.length === 1 ? '' : 's'}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button className={`${action} bg-clay-600 text-white`} onClick={() => photo.current?.click()}>
          <span className="text-3xl">📷</span><span className="text-sm leading-tight">Foto al chat</span>
        </button>
        <button className={`${action} bg-white text-gable-900 ring-1 ring-sand-200`} onClick={() => setCreating(true)}>
          <span className="text-3xl">⚠️</span><span className="text-sm leading-tight">Nueva incidencia</span>
        </button>
        <button className={`${action} bg-white text-gable-900 ring-1 ring-sand-200`} onClick={() => setInvoicing(true)}>
          <span className="text-3xl">🧾</span><span className="text-sm leading-tight">Subir factura</span>
        </button>
        <Link to="chat" className={`${action} bg-white text-gable-900 ring-1 ring-sand-200`}>
          <span className="text-3xl">💬</span><span className="text-sm leading-tight">Escribir al propietario</span>
        </Link>
        <input ref={photo} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void sendPhoto(f); e.target.value = '' }} />
      </div>
      {flash && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{flash}</p>}

      <WeeklyEditor projectId={project.id} people={people} />

      <Card>
        <h3 className="font-semibold">Fases en marcha</h3>
        <p className="text-sm text-gable-700">Marca los hitos según los terminas: el % de la fase y de la reforma se calcula solo y el propietario recibe el aviso en el chat.</p>
        {ms.length === 0 && (
          <Link to="plan" className="mt-4 flex items-center gap-3 rounded-2xl bg-clay-100 p-4 font-semibold text-clay-600">🧩 Montar el plan de reforma: marca qué se hace en la casa →</Link>
        )}
        <ul className="mt-3 space-y-4">
          {active.map((m) => {
            const pct = Number(m.progress_pct)
            const late = m.end_date < today
            return (
              <li key={m.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-medium">{m.name}</p>
                  <p className="tabular shrink-0 text-lg font-semibold">{formatPct(pct)}</p>
                </div>
                <p className={`text-xs ${late ? 'font-medium text-clay-600' : 'text-gable-700'}`}>
                  {late ? `Tenía que acabar el ${formatDate(m.end_date, 'short')}` : `Hasta el ${formatDate(m.end_date, 'short')}`}
                </p>
                <div className="mt-2 h-3 rounded-full bg-sand-200"><div className={`h-3 rounded-full ${late ? 'bg-clay-500' : 'bg-gable-700'}`} style={{ width: `${pct}%` }} /></div>
                {tasks[m.id]?.length ? (
                  <>
                    <ul className="mt-3 space-y-1.5">
                      {tasks[m.id].map((t) => (
                        <li key={t.id}>
                          <button onClick={() => void toggleTask(t)} aria-pressed={!!t.done_at}
                            className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left transition active:scale-[.99] ${t.done_at ? 'bg-gable-50' : 'bg-white ring-1 ring-sand-200 hover:ring-gable-700/40'}`}>
                            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${t.done_at ? 'animate-pop bg-gable-700 text-white' : 'ring-2 ring-clay-500'}`}>{t.done_at ? '✓' : ''}</span>
                            <span className={`flex-1 ${t.done_at ? 'text-gable-700 line-through decoration-gable-700/30' : 'font-medium'}`}>{t.name}</span>
                            {t.done_at && <span className="text-xs text-gable-700">{formatDate(t.done_at.slice(0, 10), 'short')}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void addTask(m) }}>
                      <input value={newTask[m.id] ?? ''} onChange={(e) => setNewTask({ ...newTask, [m.id]: e.target.value })} placeholder="+ Añadir hito a esta fase"
                        className="min-h-10 flex-1 rounded-lg border border-dashed border-sand-200 bg-transparent px-3 text-sm" />
                    </form>
                  </>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className="min-h-11 rounded-lg px-4 ring-1 ring-sand-200" aria-label={`Bajar 10 % ${m.name}`} onClick={() => void setPct(m, pct - 10)}>−10 %</button>
                    <button className="min-h-11 rounded-lg px-4 ring-1 ring-sand-200" aria-label={`Subir 10 % ${m.name}`} onClick={() => void setPct(m, pct + 10)}>+10 %</button>
                    <button className="min-h-11 rounded-lg bg-gable-50 px-4 font-medium text-gable-800" onClick={() => void setPct(m, 100)}>✓ Terminada</button>
                    {changed.has(m.id) && <button className="min-h-11 rounded-lg bg-gable-800 px-4 font-medium text-white" onClick={() => void share(m)}>Avisar en el chat</button>}
                  </div>
                )}
              </li>
            )
          })}
          {active.length === 0 && <li className="text-sm text-gable-700">No hay fases en marcha hoy.</li>}
        </ul>
        {upcoming.length > 0 && (
          <p className="mt-4 border-t border-sand-200 pt-3 text-sm text-gable-700">
            Próximamente: {upcoming.map((m) => `${m.name} (${formatDate(m.start_date, 'short')})`).join(' · ')}
          </p>
        )}
        <button className="mt-3 text-sm font-medium text-gable-800 underline" onClick={() => setShowPlan(!showPlan)}>{showPlan ? 'Ocultar plan completo' : 'Ver plan completo'}</button>
        {showPlan && <div className="mt-4"><PhaseTimeline milestones={ms} projectId={project.id} editable onChange={() => void reload()} /></div>}
      </Card>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card>
          <h3 className="font-semibold">Esperando al propietario</h3>
          <ul className="mt-2 space-y-2">
            {waitingOwner.map((i) => (
              <li key={i.id}><Link to={`hilos/${i.id}`} className="flex items-center gap-3">
                {i.photo_path ? <MediaImage path={i.photo_path} className="h-12 w-12 rounded-lg" /> : <span className="text-2xl">🎨</span>}
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.title}</span>
                  <span className="block text-xs text-gable-700">{statusLabel(i.kind, i.status)}{i.due_date && ` · antes del ${formatDate(i.due_date, 'short')}`}</span></span>
              </Link></li>
            ))}
            {waitingOwner.length === 0 && <li className="text-sm text-gable-700">Nada pendiente del propietario.</li>}
          </ul>
        </Card>
        <Card>
          <h3 className="font-semibold">Incidencias abiertas</h3>
          <ul className="mt-2 space-y-2">
            {incidents.map((i) => (
              <li key={i.id}><Link to={`hilos/${i.id}`} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium">#{i.number} {i.title}</span>
                {(i.priority === 'alta' || i.priority === 'urgente') && <Badge tone="clay">{i.priority === 'urgente' ? 'Urgente' : 'Alta'}</Badge>}
                {!i.client_visible && <Badge tone="gray">Interna</Badge>}
              </Link></li>
            ))}
            {incidents.length === 0 && <li className="text-sm text-gable-700">Sin incidencias abiertas.</li>}
          </ul>
        </Card>
      </div>

      {invoicing && <UploadInvoiceDialog projectId={project.id} onClose={() => setInvoicing(false)}
        onDone={() => { setInvoicing(false); setFlash('Factura subida · el propietario la ve como pendiente de abonar') }} />}
      {creating && <NewThread projectId={project.id} kind="incidencia" onClose={() => setCreating(false)}
        onCreated={async () => { setCreating(false); await reloadIssues(); say('Incidencia creada ✓') }} />}
    </div>
  )
}
