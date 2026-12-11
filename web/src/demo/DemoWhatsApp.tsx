import { useState, useSyncExternalStore } from 'react'
import { demoWa } from './supabase.demo'

const LUCIA = 'a0000000-0000-4000-8000-000000000004'

// Simula el WhatsApp de Lucía: ve los avisos con cabecera estancia · tema y responde (citando o no).
export default function DemoWhatsApp() {
  const log = useSyncExternalStore(demoWa.subscribe, demoWa.list)
  const msgs = log.filter((m) => m.to_user_id === LUCIA).slice(-8)
  const [quote, setQuote] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const quoted = msgs.find((m) => m.wa_message_id === quote)
  const send = () => {
    if (!text.trim()) return
    const r = demoWa.reply(LUCIA, text.trim(), quote)
    setResult(`Guardado en «${r.where}» (${r.reason}).`)
    setText(''); setQuote(null)
  }
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gable-700/70">📱 WhatsApp de Lucía (simulado)</p>
      <ul className="mt-1 max-h-48 space-y-1.5 overflow-y-auto rounded-lg bg-[#efeae2] p-2" data-testid="wa-log">
        {msgs.length === 0 && <li className="text-xs text-gable-700">Sin avisos todavía.</li>}
        {msgs.map((m) => (
          <li key={m.id} className={`max-w-[90%] rounded-lg px-2 py-1 text-xs shadow-sm ${m.inbound ? 'ml-auto bg-[#d9fdd3]' : 'bg-white'}`}>
            {m.header && <span className="block font-semibold">{m.header.replace(/\*/g, '')}</span>}
            <span className="block whitespace-pre-wrap">{m.body}</span>
            {!m.inbound && <button className="mt-0.5 text-[11px] text-emerald-700 underline" onClick={() => setQuote(m.wa_message_id)}>Responder citando</button>}
          </li>
        ))}
      </ul>
      {quoted && (
        <p className="mt-1 flex items-center justify-between rounded bg-emerald-50 px-2 py-1 text-[11px] text-emerald-900">
          <span className="truncate">Citando: {quoted.header.replace(/\*/g, '')}</span>
          <button className="ml-2 underline" onClick={() => setQuote(null)}>quitar</button>
        </p>
      )}
      <div className="mt-1 flex gap-1">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Responder por WhatsApp…" className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-xs ring-1 ring-sand-200" />
        <button onClick={send} className="rounded-md bg-emerald-600 px-2 py-1.5 text-xs font-medium text-white">Enviar</button>
      </div>
      {result && <p className="mt-1 text-[11px] text-gable-700" data-testid="wa-result">{result}</p>}
    </div>
  )
}
