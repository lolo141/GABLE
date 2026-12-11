import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { Avatar } from '../components/ui'
import { formatDate, formatPct } from '../lib/format'
import { uploadAttachment } from '../lib/media'
import { useProjectPeople } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { ViaWhatsApp } from './ViaWhatsApp'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Issue, Milestone, ProjectDocument } from '../lib/types'
import { DocumentCard, FileCard } from './Attachment'
import { Composer } from './Composer'
import { dayLabel, formatTime, KIND_LABEL, ROLE_SHORT, statusLabel, URL_RE, useDocuments, useIssues, useMilestones } from './data'
import { Linkified } from './Linkified'

const ROLE_COLOR: Record<string, string> = { director: 'text-gable-700', jefe_obra: 'text-clay-600', colaborador: 'text-sky-700', cliente: 'text-violet-700' }

/**
 * Conversación de la reforma: interna de Gable. Mensajes en lista (avatar, nombre, hora), sin burbujas.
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
      <div className="flex items-center gap-3 border-b border-sand-100 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight text-gable-900">Conversación de la reforma</p>
          <p className="truncate text-xs text-gable-700">{names.join(', ') || '…'}</p>
        </div>
        <div className="flex -space-x-1.5">{Object.values(people).slice(0, 4).map((p) => <span key={p.id} className="rounded-full ring-2 ring-white"><Avatar name={p.name} size={24} /></span>)}</div>
      </div>

      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}
        className="min-h-0 flex-1 overflow-y-auto bg-white px-2 py-3"><div ref={content}>
        {messages === null && <p className="p-6 text-center text-sm text-gable-700">Cargando…</p>}
        {messages?.length === 0 && (
          <p className="mx-auto mt-8 max-w-xs p-4 text-center text-sm text-gable-700">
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
              {newDay && (
                <div className="my-4 flex items-center gap-3 px-2" role="separator">
                  <span className="h-px flex-1 bg-sand-200" /><span className="text-[11px] font-medium uppercase tracking-wider text-gable-700/70">{dayLabel(m.created_at)}</span><span className="h-px flex-1 bg-sand-200" />
                </div>
              )}
              {m.kind === 'sistema' ? (
                <p className="my-1.5 flex items-center gap-2 px-3 text-xs text-gable-700">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-clay-500" aria-hidden /><span className="min-w-0">{m.body}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-gable-700/50">{formatTime(m.created_at)}</span>
                </p>
              ) : (
                <div className={`group flex gap-3 rounded-lg px-2 transition hover:bg-sand-50/70 ${grouped ? 'py-0.5' : 'mt-2 pb-0.5 pt-1.5'}`}>
                  <div className="w-8 shrink-0">{!grouped && <Avatar name={author?.name ?? '?'} size={32} />}</div>
                  <div className="min-w-0 flex-1">
                    {!grouped && (
                      <p className="flex items-baseline gap-1.5 text-sm">
                        <span className={`font-semibold ${mine ? 'text-gable-900' : ROLE_COLOR[author?.role ?? ''] ?? 'text-gable-900'}`}>{mine ? 'Tú' : author?.name ?? 'Alguien'}</span>
                        {author && !mine && <span className="text-xs text-gable-700/70">{ROLE_SHORT[author.role]}</span>}
                        <span className="text-[11px] text-gable-700/50">{formatTime(m.created_at)}</span>
                        {m.channel === 'whatsapp' && <ViaWhatsApp />}
                      </p>
                    )}
                    <div className="space-y-1.5 text-[15px] leading-relaxed text-gable-900">
                      {m.body && <Linkified text={m.body} className="block" />}
                      {m.photo_path && <MediaImage path={m.photo_path} className="max-h-72 w-full max-w-sm rounded-lg object-cover ring-1 ring-sand-200" onClick={setLightbox} />}
                      {m.file_path && <div className="max-w-sm"><FileCard path={m.file_path} name={m.file_name} mime={m.file_mime} bytes={m.file_size} /></div>}
                      {m.document_id && <div className="max-w-sm"><DocumentCard documentId={m.document_id} doc={docById.get(m.document_id)} /></div>}
                      {m.kind === 'hito' && m.milestone_id && <MilestoneCard m={msById.get(m.milestone_id)} />}
                      {m.kind === 'incidencia' && m.issue_id && <IssueCard issue={issueById.get(m.issue_id)} to={threadPath(m.issue_id)} />}
                    </div>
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
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-gable-700 hover:bg-sand-100">+</button>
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
    <div className="max-w-sm rounded-lg border border-sand-200 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gable-700">Fase de reforma</p>
      <p className="font-semibold">{m.name}</p>
      <div className="mt-1.5 h-1 rounded-full bg-sand-200"><div className="h-1 rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
      <p className="tabular mt-1 text-xs text-gable-700">{formatPct(pct)} · {formatDate(m.start_date, 'short')} – {formatDate(m.end_date, 'short')}</p>
    </div>
  )
}

function IssueCard({ issue, to }: { issue?: Issue; to: string }) {
  if (!issue) return <p className="text-sm italic text-gable-700">Hilo no disponible</p>
  return (
    <Link to={to} className="block max-w-sm rounded-lg border border-sand-200 p-3 transition hover:border-gable-700/40">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-clay-600">{KIND_LABEL[issue.kind]} #{issue.number} · {statusLabel(issue.kind, issue.status)}</p>
      <p className="font-semibold">{issue.title}</p>
      <p className="mt-0.5 text-xs font-medium text-gable-700">Abrir conversación →</p>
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
