import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { formatDate, formatPct } from '../lib/format'
import { uploadAttachment } from '../lib/media'
import { useProjectPeople } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Issue, Milestone, ProjectDocument } from '../lib/types'
import { DocumentCard, FileCard } from './Attachment'
import { Composer } from './Composer'
import { dayLabel, formatTime, KIND_LABEL, ROLE_SHORT, statusLabel, URL_RE, useDocuments, useIssues, useMilestones } from './data'
import { Linkified } from './Linkified'

const ROLE_COLOR: Record<string, string> = { director: 'text-gable-700', jefe_obra: 'text-clay-600', colaborador: 'text-sky-700', cliente: 'text-violet-700' }

/**
 * Chat de la obra al estilo WhatsApp. Hoy vive dentro de Gable; en la fase (f) cada
 * mensaje se reflejará también en el grupo de WhatsApp de la obra (canal 'whatsapp').
 */
export function ChatPanel({ projectId, staff, threadPath, className = '' }: {
  projectId: string; staff: boolean; threadPath: (issueId: string) => string; className?: string
}) {
  const user = useAuth().session?.user
  const people = useProjectPeople(projectId)
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const { milestones } = useMilestones(projectId)
  const { issues } = useIssues(projectId)
  const { docs } = useDocuments(projectId, true)
  const scroller = useRef<HTMLDivElement>(null)

  const reload = useCallback(async () => {
    const { data } = await supabase.from('chat_messages').select('*').eq('project_id', projectId).is('deleted_at', null).order('created_at')
    setMessages((data as ChatMessage[]) ?? [])
  }, [projectId])
  useEffect(() => { void reload() }, [reload])
  useProjectChanges('chat_messages', projectId, () => void reload())
  // Pegado al final como en WhatsApp, también cuando terminan de cargar las fotos (salvo si el usuario ha subido a leer).
  const stick = useRef(true)
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { stick.current = true; scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) }, [messages?.length])
  useEffect(() => {
    if (!content.current) return
    const ro = new ResizeObserver(() => { if (stick.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) })
    ro.observe(content.current)
    return () => ro.disconnect()
  }, [messages === null])

  async function post(row: Partial<ChatMessage>) {
    setError(null)
    const { error } = await supabase.from('chat_messages').insert({ project_id: projectId, author_id: user!.id, kind: 'texto', ...row })
    if (error) { setError('No se ha podido enviar. Revisa la conexión e inténtalo de nuevo.'); return false }
    await reload()
    return true
  }

  async function send(text: string, file: File | null, doc: ProjectDocument | null) {
    let att: Partial<ChatMessage> = {}
    if (file) {
      try { att = await uploadAttachment(projectId, 'chat', file) } catch { setError('No se ha podido subir el archivo.'); return false }
    }
    const link = text.match(URL_RE)?.[0] ?? null
    const kind = doc ? 'documento' : att.file_path ? 'archivo' : att.photo_path ? 'foto' : link ? 'enlace' : 'texto'
    return post({ body: text || null, link_url: link, kind, document_id: doc?.id ?? null, ...att })
  }

  const msById = new Map((milestones ?? []).map((m) => [m.id, m]))
  const issueById = new Map((issues ?? []).map((i) => [i.id, i]))
  const docById = new Map((docs ?? []).map((d) => [d.id, d]))
  const names = Object.values(people).map((p) => p.name.split(' ')[0])

  return (
    <div className={`flex min-h-0 flex-col overflow-hidden rounded-xl bg-white ring-1 ring-sand-200 ${className}`}>
      <div className="flex items-center gap-3 border-b border-sand-200 bg-gable-800 px-4 py-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M4 4h16v12H7l-3 3z" /></svg>
        </span>
        <div className="min-w-0">
          <p className="font-semibold leading-tight">Chat de la obra</p>
          <p className="truncate text-xs text-white/70">{names.join(', ') || '…'}</p>
        </div>
      </div>

      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}
        className="chat-bg min-h-0 flex-1 overflow-y-auto px-3 py-3"><div ref={content} className="space-y-1">
        {messages === null && <p className="p-6 text-center text-sm text-gable-700">Cargando…</p>}
        {messages?.length === 0 && (
          <p className="mx-auto mt-8 max-w-xs rounded-lg bg-white/90 p-4 text-center text-sm text-gable-700 shadow-sm">
            Aquí habla todo el equipo con el propietario: fotos, enlaces, fases y decisiones. Escribe el primer mensaje.
          </p>
        )}
        {messages?.map((m, i) => {
          const prev = messages[i - 1]
          const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
          const mine = m.author_id === user?.id
          const grouped = !newDay && prev?.author_id === m.author_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60000
          const author = m.author_id ? people[m.author_id] : null
          return (
            <div key={m.id}>
              {newDay && <div className="my-3 flex justify-center"><span className="rounded-md bg-white/90 px-3 py-1 text-xs font-medium text-gable-700 shadow-sm">{dayLabel(m.created_at)}</span></div>}
              {m.kind === 'sistema' ? (
                <div className="my-2 flex justify-center"><span className="rounded-md bg-clay-100 px-3 py-1 text-center text-xs text-clay-600">{m.body}</span></div>
              ) : (
                <div className={`flex ${mine ? 'justify-end bubble-in-r' : 'justify-start bubble-in-l'} ${grouped ? 'mt-0.5' : 'mt-2'}`}>
                  <div className={`relative max-w-[85%] rounded-xl px-2.5 pb-1.5 pt-1.5 text-[15px] shadow-sm ${mine ? 'rounded-tr-sm bg-[#DCF1E4]' : 'rounded-tl-sm bg-white'}`}>
                    {!mine && !grouped && author && (
                      <p className={`mb-0.5 text-xs font-semibold ${ROLE_COLOR[author.role] ?? ''}`}>{author.name} <span className="font-normal text-gable-700/60">· {ROLE_SHORT[author.role]}</span></p>
                    )}
                    {m.photo_path && <MediaImage path={m.photo_path} className="mb-1 max-h-72 w-full min-w-48 rounded-lg" onClick={setLightbox} />}
                    {m.file_path && <FileCard path={m.file_path} name={m.file_name} mime={m.file_mime} bytes={m.file_size} />}
                    {m.document_id && <DocumentCard documentId={m.document_id} doc={docById.get(m.document_id)} />}
                    {m.kind === 'hito' && m.milestone_id && <MilestoneCard m={msById.get(m.milestone_id)} />}
                    {m.kind === 'incidencia' && m.issue_id && <IssueCard issue={issueById.get(m.issue_id)} to={threadPath(m.issue_id)} />}
                    {m.body && <Linkified text={m.body} className="block px-0.5" />}
                    <span className="float-right ml-3 mt-1 text-[11px] leading-none text-gable-700/60">
                      {formatTime(m.created_at)}{m.channel === 'whatsapp' && ' · WhatsApp'}{mine && <span className="ml-1 text-sky-600">✓✓</span>}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div></div>

      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <Composer onSend={send} documents={docs ?? []}
        extra={staff ? (
          <button type="button" aria-label="Compartir fase o hilo" title="Compartir fase o hilo" onClick={() => setSharing(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl text-gable-700 hover:bg-sand-200">+</button>
        ) : undefined} />
      {sharing && (
        <ShareSheet milestones={(milestones ?? []).filter((m) => m.client_visible)} issues={(issues ?? []).filter((i) => i.client_visible)}
          onClose={() => setSharing(false)}
          onPick={async (row) => { setSharing(false); await post(row) }} />
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </div>
  )
}

function MilestoneCard({ m }: { m?: Milestone }) {
  if (!m) return <p className="text-sm italic text-gable-700">Fase no disponible</p>
  const pct = Number(m.progress_pct)
  return (
    <div className="mb-1 min-w-56 rounded-lg border-l-4 border-gable-700 bg-gable-50 p-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gable-700">Fase de obra</p>
      <p className="font-semibold">{m.name}</p>
      <div className="mt-1.5 h-2 rounded-full bg-sand-200"><div className="h-2 rounded-full bg-gable-700" style={{ width: `${pct}%` }} /></div>
      <p className="tabular mt-1 text-xs text-gable-700">{formatPct(pct)} · {formatDate(m.start_date, 'short')} – {formatDate(m.end_date, 'short')}</p>
    </div>
  )
}

function IssueCard({ issue, to }: { issue?: Issue; to: string }) {
  if (!issue) return <p className="text-sm italic text-gable-700">Hilo no disponible</p>
  return (
    <Link to={to} className="mb-1 block min-w-56 rounded-lg border-l-4 border-clay-500 bg-clay-100/60 p-2.5 hover:bg-clay-100">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-clay-600">{KIND_LABEL[issue.kind]} #{issue.number} · {statusLabel(issue.kind, issue.status)}</p>
      <p className="font-semibold">{issue.title}</p>
      <p className="mt-0.5 text-xs font-medium text-clay-600">Abrir conversación →</p>
    </Link>
  )
}

function ShareSheet({ milestones, issues, onPick, onClose }: {
  milestones: Milestone[]; issues: Issue[]; onPick: (row: Partial<ChatMessage>) => void; onClose: () => void
}) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <h3 className="text-lg font-semibold">Compartir en el chat</h3>
        <p className="text-sm text-gable-700">Solo aparece lo que el propietario puede ver.</p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-gable-700/70">Fases</p>
        <ul className="mt-1 divide-y divide-sand-200">
          {milestones.map((m) => (
            <li key={m.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => onPick({ kind: 'hito', milestone_id: m.id, body: null })}>
              <span>{m.name}</span><span className="tabular text-sm text-gable-700">{formatPct(m.progress_pct)}</span></button></li>
          ))}
          {!milestones.length && <li className="py-2 text-sm text-gable-700">No hay fases visibles.</li>}
        </ul>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-gable-700/70">Hilos compartidos</p>
        <ul className="mt-1 divide-y divide-sand-200">
          {issues.map((i) => (
            <li key={i.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => onPick({ kind: 'incidencia', issue_id: i.id, body: null })}>
              <span>#{i.number} {i.title}</span><span className="shrink-0 text-xs text-gable-700">{KIND_LABEL[i.kind]}</span></button></li>
          ))}
          {!issues.length && <li className="py-2 text-sm text-gable-700">No hay hilos compartidos con el propietario.</li>}
        </ul>
      </div>
    </div>
  )
}
