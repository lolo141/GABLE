import { useRef, useState, type ReactNode } from 'react'
import type { ProjectDocument } from '../lib/types'

const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/**
 * Caja de escritura de Gable: el texto arriba y debajo una barra con adjuntar (foto, PDF,
 * plano de la reforma) y «Enviar». Enter envía; Mayús+Enter, salto de línea.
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
    <div className="relative border-t border-sand-100 bg-white p-3">
      {(file || doc) && (
        <div className="animate-pop mb-2 flex items-center gap-3 rounded-xl bg-white p-2 ring-1 ring-sand-200">
          {preview ? <img src={preview} alt="" className="h-14 w-14 rounded-lg object-cover" />
            : doc ? <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-sky-50 text-2xl">📐</span>
            : <span className="flex h-14 w-11 items-center justify-center rounded-md bg-red-600 text-xs font-bold text-white">{pdf ? 'PDF' : 'DOC'}</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{doc ? doc.title : file!.name}</span>
            <span className="block text-xs text-gable-700">{doc ? 'Plano o documento de la reforma' : size(file!.size)}</span>
          </span>
          <button type="button" onClick={() => { pick(null); setDoc(null) }} className="px-2 text-sm text-gable-700 underline">Quitar</button>
        </div>
      )}

      {menu !== 'closed' && (
        <div className="animate-pop absolute bottom-full left-3 z-20 mb-1 w-72 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-sand-200">
          {menu === 'main' ? (
            <ul className="py-1 text-sm">
              <li><button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 hover:bg-sand-50" onClick={() => camera.current?.click()}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sand-100">📷</span>Foto o cámara</button></li>
              <li><button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 hover:bg-sand-50" onClick={() => anyFile.current?.click()}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sand-100">📄</span>
                <span className="text-left">PDF o archivo<span className="block text-xs text-gable-700">Factura, presupuesto, plano…</span></span></button></li>
              {documents && documents.length > 0 && (
                <li><button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 hover:bg-sand-50" onClick={() => setMenu('docs')}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sand-100">📐</span>
                  <span className="text-left">Plano de la reforma<span className="block text-xs text-gable-700">Comparte uno ya subido</span></span></button></li>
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

      <div className="rounded-xl border border-sand-200 bg-white transition focus-within:border-gable-700/50 focus-within:shadow-[0_0_0_3px_rgba(30,60,50,0.06)]">
        <textarea value={text} rows={1} placeholder={placeholder} onChange={(e) => setText(e.target.value)} aria-label="Mensaje"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
          className="block max-h-40 min-h-11 w-full resize-none rounded-t-xl bg-transparent px-3.5 pb-1 pt-3 text-[15px] outline-none placeholder:text-gable-700/50" />
        <div className="flex items-center gap-0.5 px-1.5 pb-1.5">
          {extra}
          <button type="button" aria-label="Adjuntar" title="Adjuntar foto, PDF o plano" aria-expanded={menu !== 'closed'} onClick={() => setMenu(menu === 'closed' ? 'main' : 'closed')}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gable-700 transition hover:bg-sand-100 ${menu !== 'closed' ? 'bg-sand-100' : ''}`}>
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M21 11.5 12.6 20a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>
          </button>
          <button type="button" aria-label="Adjuntar foto" title="Hacer o elegir foto" onClick={() => camera.current?.click()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gable-700 hover:bg-sand-100">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          </button>
          <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = '' }} />
          <input ref={anyFile} type="file" accept="application/pdf,image/*" className="hidden" data-testid="attach-file" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = '' }} />
          <span className="ml-auto hidden pr-2 text-[11px] text-gable-700/50 sm:inline">Enter para enviar</span>
          <button type="button" aria-label="Enviar" disabled={sending || busy || (!text.trim() && !file && !doc)} onClick={() => void send()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-gable-800 px-3 text-sm font-semibold text-white transition hover:bg-gable-900 disabled:bg-sand-200 disabled:text-gable-700/60 max-sm:ml-auto">
            Enviar
          </button>
        </div>
      </div>
    </div>
  )
}
