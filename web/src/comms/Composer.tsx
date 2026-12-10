import { useRef, useState, type ReactNode } from 'react'

/** Barra de escritura estilo WhatsApp: texto, foto y botón extra opcional (compartir fase/hilo). */
export function Composer({ onSend, placeholder = 'Escribe un mensaje', extra, busy }: {
  onSend: (text: string, file: File | null) => Promise<boolean | void>; placeholder?: string; extra?: ReactNode; busy?: boolean
}) {
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const pick = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview)
    setFile(f); setPreview(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null)
  }
  async function send() {
    if (sending || (!text.trim() && !file)) return
    setSending(true)
    const ok = await onSend(text.trim(), file)
    setSending(false)
    if (ok !== false) { setText(''); pick(null) }
  }
  return (
    <div className="border-t border-sand-200 bg-sand-50 p-2">
      {file && (
        <div className="mb-2 flex items-center gap-3 rounded-lg bg-white p-2 ring-1 ring-sand-200">
          {preview ? <img src={preview} alt="" className="h-14 w-14 rounded object-cover" /> : <span className="text-2xl">📄</span>}
          <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
          <button type="button" onClick={() => pick(null)} className="px-2 text-sm text-gable-700 underline">Quitar</button>
        </div>
      )}
      <div className="flex items-end gap-1.5">
        {extra}
        <button type="button" aria-label="Adjuntar foto" title="Adjuntar foto" onClick={() => input.current?.click()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gable-700 hover:bg-sand-200">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
        <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = '' }} />
        <textarea value={text} rows={1} placeholder={placeholder} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-sand-200 bg-white px-4 py-2.5 text-base outline-none focus:border-gable-700" />
        <button type="button" aria-label="Enviar" disabled={sending || busy || (!text.trim() && !file)} onClick={() => void send()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gable-800 text-white disabled:bg-gable-800/40">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M3 20.5 21 12 3 3.5l.01 6.6L15 12 3.01 13.9z" /></svg>
        </button>
      </div>
    </div>
  )
}
