import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox, MediaImage, useMediaUrl } from '../components/MediaImage'
import { Avatar } from '../components/ui'
import { formatDate } from '../lib/format'
import { uploadAttachment } from '../lib/media'
import { useProjectPeople } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import type { DocumentVersion, ProjectDocument } from '../lib/types'
import { FileCard } from './Attachment'
import { Composer } from './Composer'
import { dayLabel, formatTime, ROLE_SHORT } from './data'
import { Linkified } from './Linkified'

export interface DocumentComment {
  id: string; document_id: string; project_id: string; version_no: number | null; author_id: string; body: string | null
  photo_path: string | null; file_path: string | null; file_name: string | null; file_mime: string | null; file_size: number | null; created_at: string
}

/** Nº de comentarios por plano, para la lista. */
export function useDocCommentCounts(projectId: string) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('document_comment_counts', { p_project: projectId })
    setCounts(Object.fromEntries(((data as { document_id: string; comments: number }[]) ?? []).map((r) => [r.document_id, r.comments])))
  }, [projectId])
  useEffect(() => { void load() }, [load])
  useProjectChanges('document_comments', projectId, () => void load())
  return { counts, reload: load }
}

/** Plano abierto en grande con su conversación al lado (o debajo en el móvil). */
export function PlanViewer({ doc, onClose, onChanged }: { doc: ProjectDocument; onClose: () => void; onChanged?: () => void }) {
  const versions = [...(doc.document_versions ?? [])].sort((a, b) => b.version_no - a.version_no)
  const [vid, setVid] = useState(doc.current_version_id ?? versions[0]?.id)
  const v = versions.find((x) => x.id === vid) ?? versions[0]
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', k)
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={doc.title} className="fixed inset-0 z-[55] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="animate-rise flex h-[96dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:h-[92dvh] sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-sand-100 px-4 py-3 sm:px-5">
          <span className="text-2xl" aria-hidden>{doc.category === 'plano' ? '📐' : '📄'}</span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-lg font-semibold leading-tight">{doc.title}</h3>
            {v && <p className="truncate text-xs text-gable-700">v{v.version_no} · {formatDate(v.created_at.slice(0, 10), 'short')} · {v.file_name}</p>}
          </div>
          {versions.length > 1 && (
            <select aria-label="Versión" value={v?.id} onChange={(e) => setVid(e.target.value)} className="min-h-10 rounded-lg border border-sand-200 bg-white px-2 text-sm">
              {versions.map((x) => <option key={x.id} value={x.id}>v{x.version_no}{x.id === doc.current_version_id ? ' (actual)' : ''}</option>)}
            </select>
          )}
          <button onClick={onClose} aria-label="Cerrar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl text-gable-700 hover:bg-sand-100">×</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="min-h-0 flex-1 bg-sand-100 max-lg:basis-[45%]">{v ? <Preview v={v} /> : <p className="p-6 text-gable-700">Sin fichero.</p>}</div>
          <div className="flex min-h-0 flex-col border-sand-200 max-lg:basis-[55%] max-lg:border-t lg:w-[26rem] lg:border-l">
            <DocConversation doc={doc} versionNo={v?.version_no ?? null} onChanged={onChanged} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Preview({ v }: { v: DocumentVersion }) {
  const url = useMediaUrl(v.storage_path)
  if (!url) return <div className="h-full w-full animate-pulse bg-sand-200" />
  const isImg = (v.mime_type ?? '').startsWith('image/')
  return (
    <div className="relative h-full w-full">
      {isImg
        ? <img src={url} alt={v.file_name} className="h-full w-full object-contain" />
        : <iframe src={url} title={v.file_name} className="h-full w-full border-0 bg-white" />}
      <a href={url} target="_blank" rel="noopener noreferrer" className="absolute bottom-3 right-3 rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium shadow ring-1 ring-sand-200">Abrir en grande ↗</a>
    </div>
  )
}

function DocConversation({ doc, versionNo, onChanged }: { doc: ProjectDocument; versionNo: number | null; onChanged?: () => void }) {
  const me = useAuth().session?.user.id
  const people = useProjectPeople(doc.project_id)
  const [comments, setComments] = useState<DocumentComment[]>([])
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const load = useCallback(async () => {
    const { data } = await supabase.from('document_comments').select('*').eq('document_id', doc.id).is('deleted_at', null).order('created_at')
    setComments((data as DocumentComment[]) ?? [])
  }, [doc.id])
  useEffect(() => { void load() }, [load])
  useProjectChanges('document_comments', doc.project_id, () => void load())
  useLayoutEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) }, [comments.length])

  async function send(text: string, file: File | null) {
    setError(null)
    try {
      const att = file ? await uploadAttachment(doc.project_id, `doccomments/${doc.id}`, file) : {}
      const { error } = await supabase.from('document_comments').insert({ document_id: doc.id, project_id: doc.project_id, author_id: me, version_no: versionNo, body: text || null, ...att })
      if (error) throw new Error(error.message)
      await load(); onChanged?.()
      return true
    } catch { setError('No se ha podido enviar.'); return false }
  }

  let prevDay = ''
  return (
    <>
      <div className="flex items-center justify-between border-b border-sand-100 px-4 py-2.5">
        <p className="text-sm font-semibold">💬 Comentarios del plano</p>
        <span className="text-xs text-gable-700">{comments.length}</span>
      </div>
      <div ref={scroller} className="chat-bg min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {comments.length === 0 && <p className="mx-auto mt-6 max-w-xs rounded-2xl bg-white/90 p-4 text-center text-sm text-gable-700 shadow-sm">Aún no hay comentarios. Pregunta lo que quieras sobre este plano: medidas, cambios, dudas… Puedes adjuntar fotos.</p>}
        {comments.map((c) => {
          const mine = c.author_id === me
          const a = people[c.author_id]
          const day = new Date(c.created_at).toDateString()
          const chip = day !== prevDay ? (prevDay = day, <div key={`d-${c.id}`} className="flex justify-center py-1"><span className="rounded-full bg-white/90 px-3 py-0.5 text-[11px] font-medium text-gable-700 shadow-sm">{dayLabel(c.created_at)}</span></div>) : null
          return [chip,
            <div key={c.id} className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
              {!mine && <Avatar name={a?.name ?? '?'} size={28} />}
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] shadow-sm ${mine ? 'rounded-br-sm bg-[#DCF1E4]' : 'rounded-bl-sm bg-white'}`}>
                {!mine && a && <p className="text-xs font-semibold text-gable-700">{a.name.split(' ')[0]} <span className="font-normal text-gable-700/60">· {ROLE_SHORT[a.role]}</span></p>}
                {c.photo_path && <MediaImage path={c.photo_path} className="my-1 max-h-52 w-full min-w-40 rounded-xl" onClick={setLightbox} />}
                {c.file_path && <FileCard path={c.file_path} name={c.file_name} mime={c.file_mime} bytes={c.file_size} />}
                {c.body && <Linkified text={c.body} className="block" />}
                <span className="float-right ml-3 mt-0.5 text-[10px] text-gable-700/60">{c.version_no ? `v${c.version_no} · ` : ''}{formatTime(c.created_at)}</span>
              </div>
            </div>]
        })}
      </div>
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <Composer onSend={(t, f) => send(t, f)} placeholder="Comenta este plano…" />
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </>
  )
}
