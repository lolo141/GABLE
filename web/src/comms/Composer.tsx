import { useRef, useState, type ReactNode } from 'react'
import type { ProjectDocument } from '../lib/types'

const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/**
 * Barra de escritura estilo WhatsApp: texto, cámara y 📎 para adjuntar un PDF (factura,
 * presupuesto, plano…) o un plano/documento ya subido a la obra.
 */
export function Composer({ onSend, placeholder = 'Escribe un mensaje', extra, busy, documents }: {
  onSend: (text: string, file: File | null, doc: ProjectDocument | null) => Promise<boolean | void>
  placeholder?: string; extra?: ReactNode; busy?: boolean; documents?: ProjectDocument[]
}) {
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [doc, setDoc] = useState<ProjectDocument | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [menu, setMenu] = useState<'closed' | 'main' | 'docs'>('closed')
  const camera = useRef<HTMLInputElement>(null)
  const anyFile = useRef<HTMLInputElement>(null)
  const pick = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview)
    setFile(f); setDoc(null); setMenu('closed')
    setPreview(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null)
  }
  async function send() {
    if (sending || (!text.trim() && !file && !doc)) return
    setSending(true)
    const ok = await onSend(text.trim(), file, doc)
    setSending(false)
    if (ok !== false) { setText(''); pick(null); setDoc(null) }
  }
  const pdf = file && !file.type.startsWith('image/')

  return (
    <div className="relative border-t border-sand-200 bg-sand-50 p-2">
      {(file || doc) && (
        <div className="animate-pop mb-2 flex items-center gap-3 rounded-xl bg-white p-2 ring-1 ring-sand-200">
          {preview ? <img src={preview} alt="" className="h-14 w-14 rounded-lg object-cover" />
            : doc ? <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-sky-50 text-2xl">📐</span>
            : <span className="flex h-14 w-11 items-center justify-center rounded-md bg-red-600 text-xs font-bold text-white">{pdf ? 'PDF' : 'DOC'}</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{doc ? doc.title : file!.name}</span>
            <span className="block text-xs text-gable-700">{doc ? 'Plano o documento de la obra' : size(file!.size)}</span>
          </span>
          <button type="button" onClick={() => { pick(null); setDoc(null) }} className="px-2 text-sm text-gable-700 underline">Quitar</button>
        </div>
      )}

      {menu !== 'closed' && (
        <div className="animate-pop absolute bottom-full left-2 z-20 mb-2 w-72 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-sand-200">
          {menu === 'main' ? (
            <ul className="py-1 text-[15px]">
              <li><button type="button" className="flex w-full items-center gap-3 px-4 py-3 hover:bg-sand-50" onClick={() => camera.current?.click()}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-clay-500 text-white">📷</span>Foto o cámara</button></li>
              <li><button type="button" className="flex w-full items-center gap-3 px-4 py-3 hover:bg-sand-50" onClick={() => anyFile.current?.click()}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white">📄</span>
                <span className="text-left">PDF o archivo<span className="block text-xs text-gable-700">Factura, presupuesto, plano…</span></span></button></li>
              {documents && documents.length > 0 && (
                <li><button type="button" className="flex w-full items-center gap-3 px-4 py-3 hover:bg-sand-50" onClick={() => setMenu('docs')}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-700 text-white">📐</span>
                  <span className="text-left">Plano de la obra<span className="block text-xs text-gable-700">Comparte uno ya subido</span></span></button></li>
              )}
            </ul>
          ) : (
            <div>
              <button type="button" className="w-full px-4 py-2 text-left text-sm text-gable-700 underline" onClick={() => setMenu('main')}>← Volver</button>
              <ul className="max-h-64 overflow-y-auto pb-1">
                {(documents ?? []).map((d) => (
                  <li key={d.id}><button type="button" className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-sand-50" onClick={() => { pick(null); setDoc(d); setMenu('closed') }}>
                    <span>{d.category === 'plano' ? '📐' : '📄'}</span><span className="min-w-0 flex-1 truncate">{d.title}</span></button></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex items-end gap-1">
        {extra}
        <button type="button" aria-label="Adjuntar" title="Adjuntar foto, PDF o plano" aria-expanded={menu !== 'closed'} onClick={() => setMenu(menu === 'closed' ? 'main' : 'closed')}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gable-700 transition hover:bg-sand-200 ${menu !== 'closed' ? 'rotate-45 bg-sand-200' : ''}`}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M21 11.5 12.6 20a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>
        </button>
        <button type="button" aria-label="Adjuntar foto" title="Hacer o elegir foto" onClick={() => camera.current?.click()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gable-700 hover:bg-sand-200">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = '' }} />
        <input ref={anyFile} type="file" accept="application/pdf,image/*" className="hidden" data-testid="attach-file" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = '' }} />
        <textarea value={text} rows={1} placeholder={placeholder} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
          className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-sand-200 bg-white px-4 py-2.5 text-base outline-none focus:border-gable-700" />
        <button type="button" aria-label="Enviar" disabled={sending || busy || (!text.trim() && !file && !doc)} onClick={() => void send()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gable-800 text-white transition active:scale-90 disabled:bg-gable-800/40">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M3 20.5 21 12 3 3.5l.01 6.6L15 12 3.01 13.9z" /></svg>
        </button>
      </div>
    </div>
  )
}
