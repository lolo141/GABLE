import { StatePill, STATE_STYLE, topicState } from './status'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { Avatar } from '../components/ui'
import { formatDate } from '../lib/format'
import { uploadAttachment } from '../lib/media'
import type { Person } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { ViaWhatsApp } from './ViaWhatsApp'
import { supabase } from '../lib/supabase'
import type { Issue, IssueComment, ProjectDocument } from '../lib/types'
import { DocumentCard, FileCard } from './Attachment'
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

/** Conversación de un tema en burbujas: el planteamiento, las respuestas. Todo dentro de Gable. */
export function TopicConversation({ projectId, issue, people, maxHeight = 'max-h-[60dvh]', onChanged }: {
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

  const bubble = (key: string, authorId: string | null, at: string, body: string | null, photo: string | null, opening = false, c?: IssueComment) => {
    const mine = authorId === me
    const a = authorId ? people[authorId] : null
    return (
      <div key={key} className={`flex gap-3 rounded-lg px-2 py-2 ${opening ? 'mb-1 border border-sand-200 bg-sand-50/60' : ''}`}>
        <Avatar name={a?.name ?? '?'} size={32} />
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-1.5 text-sm">
            <span className="font-semibold text-gable-900">{mine ? 'Tú' : a?.name ?? 'Alguien'}</span>
            {a && !mine && <span className="text-xs text-gable-700/70">{ROLE_SHORT[a.role]}</span>}
            <span className="text-[11px] text-gable-700/50">{formatTime(at)}</span>
            {c?.channel === 'whatsapp' && <ViaWhatsApp />}
            {opening && <span className="ml-auto text-[11px] font-medium uppercase tracking-wider text-gable-700/60">Planteamiento</span>}
          </p>
          {opening && <p className="mt-0.5 font-semibold text-gable-900">{issue.title}</p>}
          <div className="mt-0.5 space-y-1.5 text-[15px] leading-relaxed text-gable-900">
            {body && <Linkified text={body} className="block" />}
            {photo && <MediaImage path={photo} className="max-h-60 w-full max-w-sm rounded-lg object-cover ring-1 ring-sand-200" onClick={setLightbox} />}
            {c?.file_path && <div className="max-w-sm"><FileCard path={c.file_path} name={c.file_name} mime={c.file_mime} bytes={c.file_size} /></div>}
            {c?.document_id && <div className="max-w-sm"><DocumentCard documentId={c.document_id} doc={(docs ?? []).find((d) => d.id === c.document_id)} /></div>}
          </div>
        </div>
      </div>
    )
  }

  let prevDay = ''
  const dayChip = (at: string) => {
    const d = new Date(at).toDateString()
    if (d === prevDay) return null
    prevDay = d
    return <div key={`d-${at}`} className="my-2 flex items-center gap-3 px-2" role="separator"><span className="h-px flex-1 bg-sand-200" /><span className="text-[11px] font-medium uppercase tracking-wider text-gable-700/70">{dayLabel(at)}</span><span className="h-px flex-1 bg-sand-200" /></div>
  }

  return (
    <div className="overflow-hidden rounded-xl border border-sand-200 bg-white">
      <div ref={scroller} className={`overflow-y-auto px-2 py-2 ${maxHeight}`}>
        {dayChip(issue.created_at)}
        {bubble('opening', issue.created_by, issue.created_at, issue.description, issue.photo_path, true)}
        {comments.map((c) => [dayChip(c.created_at), bubble(c.id, c.author_id, c.created_at, c.body, c.photo_path, false, c)])}
        {done && (
          <p className="my-2 flex items-center gap-2 px-3 text-xs font-medium text-emerald-700"><span aria-hidden>✓</span>{issue.kind === 'decision' ? 'Decisión acordada' : 'Resuelto'}</p>
        )}
      </div>
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <Composer onSend={send} documents={docs ?? []} placeholder={iAmClient ? `Escribe a ${creator?.name.split(' ')[0] ?? 'tu equipo'}…` : 'Escribe una respuesta…'} />
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </div>
  )
}
