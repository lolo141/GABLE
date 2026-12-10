import { useState } from 'react'
import { Lightbox } from '../components/MediaImage'
import { mediaUrl } from '../lib/media'
import { supabase } from '../lib/supabase'
import type { ProjectDocument } from '../lib/types'

const size = (b?: number | null) => (b == null ? '' : b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const isImage = (mime?: string | null, path?: string | null) => (mime ?? '').startsWith('image/') || /\.(svg|png|jpe?g|webp)$/i.test(path ?? '')

async function openPath(path: string, mime: string | null | undefined, setLightbox: (u: string) => void) {
  const url = await mediaUrl(path)
  if (!url) return
  if (isImage(mime, path)) setLightbox(url)
  else window.open(url, '_blank', 'noopener')
}

/** Tarjeta de un archivo adjunto (PDF, factura, plano…) dentro de una burbuja. */
export function FileCard({ path, name, mime, bytes }: { path: string; name?: string | null; mime?: string | null; bytes?: number | null }) {
  const [lb, setLb] = useState<string | null>(null)
  const pdf = (mime ?? '').includes('pdf') || /\.pdf$/i.test(name ?? '')
  return (
    <>
      <button type="button" onClick={() => void openPath(path, mime, setLb)}
        className="mb-1 flex w-full min-w-56 items-center gap-3 rounded-xl bg-black/[.04] p-2.5 text-left hover:bg-black/[.07]">
        <span className={`flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white ${pdf ? 'bg-red-600' : 'bg-gable-700'}`}>{pdf ? 'PDF' : 'DOC'}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name ?? 'Archivo'}</span>
          <span className="block text-xs text-gable-700">{[size(bytes), 'Toca para abrir'].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <Lightbox url={lb} onClose={() => setLb(null)} />
    </>
  )
}

/** Tarjeta de un plano o documento de la obra compartido en la conversación (siempre su última versión). */
export function DocumentCard({ documentId, doc }: { documentId: string; doc?: ProjectDocument }) {
  const [lb, setLb] = useState<string | null>(null)
  async function open() {
    const { data: d } = await supabase.from('documents').select('*').eq('id', documentId).maybeSingle()
    const cur = (d as ProjectDocument | null)?.current_version_id
    if (!cur) return
    const { data: v } = await supabase.from('document_versions').select('*').eq('id', cur).maybeSingle()
    const ver = v as { storage_path: string; mime_type: string | null } | null
    if (ver) await openPath(ver.storage_path, ver.mime_type, setLb)
  }
  return (
    <>
      <button type="button" onClick={() => void open()}
        className="mb-1 flex w-full min-w-56 items-center gap-3 rounded-xl border-l-4 border-sky-700 bg-sky-50 p-2.5 text-left hover:bg-sky-100">
        <span className="text-2xl">{doc?.category === 'plano' ? '📐' : '📄'}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-sky-800">{doc?.category === 'plano' ? 'Plano de la obra' : 'Documento de la obra'}</span>
          <span className="block truncate font-semibold">{doc?.title ?? 'Documento'}</span>
          <span className="block text-xs text-sky-800">Última versión · toca para abrir</span>
        </span>
      </button>
      <Lightbox url={lb} onClose={() => setLb(null)} />
    </>
  )
}
