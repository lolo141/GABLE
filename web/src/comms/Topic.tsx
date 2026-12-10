import { StatePill, STATE_STYLE, topicState } from './status'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { Avatar } from '../components/ui'
import { formatDate } from '../lib/format'
import { uploadAttachment } from '../lib/media'
import type { Person } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import type { Issue, IssueComment, ProjectDocument } from '../lib/types'
import { DocumentCard, FileCard } from './Attachment'
import { whatsappLink } from '../lib/whatsapp'
import { Composer } from './Composer'
import { dayLabel, formatTime, KIND_LABEL, relativeShort, ROLE_SHORT , useDocuments } from './data'
import { Linkified } from './Linkified'

export interface LastComment { count: number; last: Pick<IssueComment, 'author_id' | 'body' | 'photo_path' | 'created_at'> | null }

/** Nº de mensajes y último mensaje de cada tema, para la vista previa de las burbujas. */
export function useLastComments(projectId: string | undefined, deps: unknown[] = []) {
  const [map, setMap] = useState<Record<string, LastComment>>({})
  const load = useCallback(async () => {
    if (!projectId) return
    const { data } = await supabase.from('issue_comments').select('issue_id, author_id, body, photo_path, created_at').eq('project_id', projectId).order('created_at')
    const m: Record<string, LastComment> = {}
    for (const c of (data as (LastComment['last'] & { issue_id: string })[]) ?? []) {
      m[c.issue_id] = { count: (m[c.issue_id]?.count ?? 0) + 1, last: c }
    }
    setMap(m)
  }, [projectId])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load, ...deps])
  useProjectChanges('issue_comments', projectId, () => void load())
  return map
}

/** Con quién seguir el tema por WhatsApp: el propietario habla con el equipo y el equipo con el propietario. */
export function whatsappCounterpart(issue: Issue, people: Record<string, Person>, me: string | undefined): Person | null {
  const meRole = me ? people[me]?.role : undefined
  const list = Object.values(people).filter((p) => p.id !== me && p.phone)
  if (meRole === 'cliente') {
    const creator = issue.created_by ? people[issue.created_by] : undefined
    if (creator && creator.id !== me && creator.phone && creator.role !== 'cliente') return creator
    return list.find((p) => p.role === 'jefe_obra') ?? list.find((p) => p.role === 'director') ?? null
  }
  return list.find((p) => p.role === 'cliente') ?? null
}

export function WhatsAppButton({ to, text, className = '' }: { to: Person | null; text: string; className?: string }) {
  if (!to?.phone) return null
  return (
    <a href={whatsappLink(to.phone, text)} target="_blank" rel="noopener noreferrer"
      className={`inline-flex min-h-10 items-center gap-2 rounded-full bg-[#25D366] px-3.5 text-sm font-semibold text-white shadow-sm hover:brightness-95 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.1-4.7-4-4.9-4.2-.1-.2-1.2-1.6-1.2-3s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.4z" /></svg>
      Seguir por WhatsApp con {to.name.split(' ')[0]}
    </a>
  )
}

/** Burbuja de un tema (decisión o aviso): quién lo abrió, el título y la última respuesta. */
export function TopicBubble({ issue, people, info, me, active, showInternal, owner }: {
  issue: Issue; people: Record<string, Person>; info?: LastComment; me?: string; active?: boolean; showInternal?: boolean; owner?: boolean
}) {
  const creator = issue.created_by ? people[issue.created_by] : null
  const last = info?.last
  const lastAuthor = last ? (last.author_id === me ? 'Tú' : people[last.author_id]?.name.split(' ')[0]) : null
  const done = issue.status === 'resuelta' || issue.status === 'cerrada'
  const decision = issue.kind === 'decision'
  const waitingMe = !done && last && last.author_id !== me
  return (
    <div className={`animate-rise flex items-start gap-2.5 ${done && !active ? 'opacity-70 hover:opacity-100' : ''}`}>
      <Avatar name={creator?.name ?? '?'} size={36} />
      <div className={`relative min-w-0 flex-1 overflow-hidden rounded-2xl rounded-tl-sm py-2.5 pl-4 pr-3.5 text-left shadow-sm ring-1 transition
        before:absolute before:inset-y-0 before:left-0 before:w-1.5 ${STATE_STYLE[topicState(issue.status)].stripe}
        ${active ? 'bg-gable-50 ring-gable-700' : done ? 'bg-sand-50 ring-sand-200' : decision ? 'bg-white ring-sand-200 hover:ring-gable-700/40' : 'bg-clay-100/50 ring-clay-100 hover:ring-clay-500/40'}`}>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-semibold uppercase tracking-wide">
          <span className={decision ? 'text-gable-700' : 'text-clay-600'}>{decision ? '🎨' : '⚠️'} {KIND_LABEL[issue.kind]}</span>
          {showInternal && !issue.client_visible && <span className="rounded bg-sand-200 px-1 text-gable-700">Interno</span>}
          <span className="ml-auto normal-case tracking-normal"><StatePill kind={issue.kind} status={issue.status} owner={owner} /></span>
        </p>
        <div className="mt-0.5 flex gap-3">
          <div className="min-w-0 flex-1">
            <p className={`font-semibold leading-snug ${done ? 'text-gable-700 line-through decoration-gable-700/30' : ''}`}>{issue.title}</p>
            {last ? (
              <p className="mt-0.5 line-clamp-2 text-sm text-gable-800">
                <span className="font-medium">{lastAuthor}:</span> {last.body ?? (last.photo_path ? '📷 Foto' : '📎 Adjunto')}
              </p>
            ) : issue.description && <p className="mt-0.5 line-clamp-2 text-sm text-gable-700">{issue.description}</p>}
          </div>
          {issue.photo_path && <MediaImage path={issue.photo_path} className="h-12 w-12 shrink-0 rounded-lg" />}
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-gable-700">
          <span>💬 {info?.count ?? 0}</span>
          <span>{relativeShort(last?.created_at ?? issue.updated_at)}</span>
          {issue.due_date && !done && <span className="font-medium text-clay-600">antes del {formatDate(issue.due_date, 'short')}</span>}
          {done && issue.resolved_at && <span className="font-medium text-emerald-700">✓ {issue.kind === 'decision' ? 'Decidido' : 'Resuelto'} el {formatDate(issue.resolved_at, 'short')}</span>}
          {waitingMe && <span className="ml-auto rounded-full bg-clay-500 px-2 py-0.5 font-semibold text-white">Nuevo</span>}
        </p>
      </div>
    </div>
  )
}

const QUICK: Record<'decision' | 'incidencia', string[]> = {
  decision: ['✅ Doy mi OK, adelante con esta opción.', '🤔 Prefiero otra opción. ¿Me enseñáis alternativas?', '📞 ¿Me llamáis para comentarlo?'],
  incidencia: ['👍 Entendido, gracias por avisar.', '¿Afecta al plazo o al presupuesto?', '📞 ¿Me llamáis para comentarlo?'],
}
const QUICK_STAFF = ['👍 Recibido, lo revisamos hoy.', '📷 Te mando fotos en un rato.', 'Lo vemos el próximo día en obra.']

/** Conversación de un tema en burbujas: el planteamiento, las respuestas, respuestas rápidas y WhatsApp. */
export function TopicConversation({ projectId, issue, people, projectName, maxHeight = 'max-h-[60dvh]', onChanged }: {
  projectId: string; issue: Issue; people: Record<string, Person>; projectName?: string; maxHeight?: string; onChanged?: () => void
}) {
  const me = useAuth().session?.user.id
  const [comments, setComments] = useState<IssueComment[]>([])
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const { docs } = useDocuments(projectId, true)
  const load = useCallback(async () => {
    const { data } = await supabase.from('issue_comments').select('*').eq('issue_id', issue.id).order('created_at')
    setComments((data as IssueComment[]) ?? [])
  }, [issue.id])
  useEffect(() => { void load() }, [load])
  useProjectChanges('issue_comments', projectId, () => void load())
  useLayoutEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) }, [comments.length])

  async function send(text: string, file: File | null, doc: ProjectDocument | null = null) {
    setError(null)
    try {
      const att = file ? await uploadAttachment(projectId, `issues/${issue.id}`, file) : {}
      const { error } = await supabase.from('issue_comments').insert({ issue_id: issue.id, project_id: projectId, author_id: me, body: text || null, document_id: doc?.id ?? null, ...att })
      if (error) throw new Error(error.message)
      await load(); onChanged?.()
      return true
    } catch { setError('No se ha podido enviar.'); return false }
  }

  const iAmClient = me ? people[me]?.role === 'cliente' : false
  const done = issue.status === 'resuelta' || issue.status === 'cerrada'
  const creator = issue.created_by ? people[issue.created_by] : null
  const waTo = whatsappCounterpart(issue, people, me)
  const quick = iAmClient ? QUICK[issue.kind] : QUICK_STAFF
  const usedQuick = new Set(comments.filter((c) => c.author_id === me).map((c) => c.body))

  const bubble = (key: string, authorId: string | null, at: string, body: string | null, photo: string | null, opening = false, c?: IssueComment) => {
    const mine = authorId === me
    const a = authorId ? people[authorId] : null
    return (
      <div key={key} className={`flex items-end gap-2 ${mine ? 'justify-end bubble-in-r' : 'justify-start bubble-in-l'}`}>
        {!mine && <Avatar name={a?.name ?? '?'} size={28} />}
        <div className={`relative max-w-[82%] rounded-2xl px-3 py-2 text-[15px] shadow-sm ${mine ? 'rounded-br-sm bg-[#DCF1E4]' : 'rounded-bl-sm bg-white'} ${opening ? 'ring-1 ring-gable-700/20' : ''}`}>
          {!mine && a && <p className="text-xs font-semibold text-gable-700">{a.name.split(' ')[0]} <span className="font-normal text-gable-700/60">· {ROLE_SHORT[a.role]}</span></p>}
          {opening && <p className="mt-0.5 font-semibold">{issue.title}</p>}
          {photo && <MediaImage path={photo} className="my-1 max-h-60 w-full min-w-44 rounded-xl" onClick={setLightbox} />}
          {c?.file_path && <FileCard path={c.file_path} name={c.file_name} mime={c.file_mime} bytes={c.file_size} />}
          {c?.document_id && <DocumentCard documentId={c.document_id} doc={(docs ?? []).find((d) => d.id === c.document_id)} />}
          {body && <Linkified text={body} className="block" />}
          <span className="float-right ml-3 mt-0.5 text-[10px] text-gable-700/60">{formatTime(at)}</span>
        </div>
      </div>
    )
  }

  let prevDay = ''
  const dayChip = (at: string) => {
    const d = new Date(at).toDateString()
    if (d === prevDay) return null
    prevDay = d
    return <div key={`d-${at}`} className="flex justify-center py-1"><span className="rounded-full bg-white/90 px-3 py-0.5 text-[11px] font-medium text-gable-700 shadow-sm">{dayLabel(at)}</span></div>
  }

  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-sand-200">
      <div ref={scroller} className={`chat-bg space-y-2 overflow-y-auto px-3 py-3 ${maxHeight}`}>
        {dayChip(issue.created_at)}
        {bubble('opening', issue.created_by, issue.created_at, issue.description, issue.photo_path, true)}
        {comments.map((c) => [dayChip(c.created_at), bubble(c.id, c.author_id, c.created_at, c.body, c.photo_path, false, c)])}
        {done && (
          <div className="flex justify-center py-1"><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">✓ {issue.kind === 'decision' ? 'Decisión acordada' : 'Resuelto'}</span></div>
        )}
      </div>
      {!done && (
        <div className="flex gap-2 overflow-x-auto bg-sand-50 px-2 pt-2">
          {quick.filter((q) => !usedQuick.has(q)).map((q) => (
            <button key={q} onClick={() => void send(q, null)}
              className="shrink-0 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-sm text-gable-800 shadow-sm ring-1 ring-sand-200 hover:bg-gable-50">{q}</button>
          ))}
        </div>
      )}
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <Composer onSend={send} documents={docs ?? []} placeholder={iAmClient ? `Escribe a ${creator?.name.split(' ')[0] ?? 'tu equipo'}…` : 'Escribe una respuesta…'} />
      {waTo && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-200 bg-white px-3 py-2">
          <span className="text-xs text-gable-700">¿Prefieres hablarlo por WhatsApp?</span>
          <WhatsAppButton to={waTo} text={`Hola ${waTo.name.split(' ')[0]}, sobre «${issue.title}»${projectName ? ` (${projectName})` : ''}: `} />
        </div>
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </div>
  )
}
