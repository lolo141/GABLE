import { createPortal } from 'react-dom'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox } from '../components/MediaImage'
import { Alert, Button, Field, Input } from '../components/ui'
import { formatDate, formatEUR, parseEURInput } from '../lib/format'
import { mediaUrl, prepareUpload, uploadPrepared } from '../lib/media'
import type { Person } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import type { ClientPayment, InvoiceSummary } from '../lib/types'

/**
 * Facturas de obra que paga el propietario (Obramat, fontanero…). Tres estados:
 * pendiente de abonar → avisado (el propietario dice que ha pagado) → pagada (el equipo lo confirma).
 */
export type InvoiceState = 'pendiente' | 'avisado' | 'pagada'
export const invoiceState = (p: ClientPayment): InvoiceState => (p.paid_at ? 'pagada' : p.paid_reported_at ? 'avisado' : 'pendiente')

const PILL: Record<InvoiceState, { cls: string; icon: string; owner: string; staff: string }> = {
  pendiente: { cls: 'bg-clay-500 text-white', icon: '●', owner: 'Pendiente de abonar', staff: 'Pendiente de abonar' },
  avisado: { cls: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300', icon: '◐', owner: 'Pagada · falta confirmar', staff: 'Dice que la ha pagado' },
  pagada: { cls: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200', icon: '✓', owner: 'Pagada', staff: 'Pagada' },
}
export function InvoicePill({ p, owner }: { p: ClientPayment; owner?: boolean }) {
  const st = invoiceState(p)
  return <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${PILL[st].cls}`}><span aria-hidden>{PILL[st].icon}</span>{owner ? PILL[st].owner : PILL[st].staff}</span>
}

export function useInvoices(projectId: string | undefined, clientOnly = false) {
  const [invoices, setInvoices] = useState<ClientPayment[] | null>(null)
  const [summary, setSummary] = useState<InvoiceSummary | null>(null)
  const reload = useCallback(async () => {
    if (!projectId) return
    const [{ data }, { data: s }] = await Promise.all([
      supabase.from('client_payments').select('*').eq('project_id', projectId).eq('kind', 'factura').is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.rpc('invoice_summary', { p_project: projectId }),
    ])
    const rows = ((data as ClientPayment[]) ?? []).filter((p) => !clientOnly || p.client_visible)
    const rank = (p: ClientPayment) => ({ pendiente: 0, avisado: 1, pagada: 2 })[invoiceState(p)]
    setInvoices(rows.sort((a, b) => rank(a) - rank(b) || String(b.created_at).localeCompare(String(a.created_at))))
    setSummary(((s as InvoiceSummary[] | null) ?? [])[0] ?? null)
  }, [projectId, clientOnly])
  useEffect(() => { void reload() }, [reload])
  useProjectChanges('client_payments', projectId, () => void reload())
  return { invoices, summary, reload }
}

async function openFile(path: string, setLightbox: (u: string) => void) {
  const u = await mediaUrl(path)
  if (!u) return
  if (/\.(svg|png|jpe?g|webp)$/i.test(path)) setLightbox(u)
  else window.open(u, '_blank', 'noopener')
}

/** Lista de facturas. El propietario puede avisar del pago; dirección y jefe de obra lo confirman. */
export function InvoiceList({ invoices, people, owner, canConfirm, canRemind, onChanged, compact }: {
  invoices: ClientPayment[]; people?: Record<string, Person>; owner?: boolean; canConfirm?: boolean; canRemind?: boolean; onChanged: () => void; compact?: boolean
}) {
  const me = useAuth().session?.user.id
  const [reminded, setReminded] = useState<Set<string>>(new Set())
  /** Reclamar el pago: deja un recordatorio en el chat de la obra, que le llega al propietario. */
  async function remind(p: ClientPayment) {
    setBusy(p.id)
    const body = `🔔 Recordatorio: queda pendiente abonar la factura de ${p.supplier || p.concept} (${formatEUR(p.total)})${p.due_date ? `, antes del ${formatDate(p.due_date, 'short')}` : ''}. Cuando la pagues, pulsa «Ya la he pagado» en Pagos y facturas.`
    await supabase.from('chat_messages').insert({ project_id: p.project_id, author_id: me, kind: 'texto', body })
    setReminded(new Set(reminded).add(p.id)); setBusy(null)
  }
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [paying, setPaying] = useState<ClientPayment | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  async function confirm(p: ClientPayment) {
    setBusy(p.id)
    await supabase.from('client_payments').update({ paid_at: new Date().toLocaleDateString('sv-SE') }).eq('id', p.id)
    setBusy(null); onChanged()
  }
  return (
    <>
      <ul className="space-y-2">
        {invoices.map((p, k) => {
          const st = invoiceState(p)
          const by = p.created_by && people?.[p.created_by]
          return (
            <li key={p.id} style={{ animationDelay: `${k * 40}ms` }}
              className={`animate-rise relative rounded-lg px-3 py-2.5 ring-1 ring-sand-200 ${st === 'pagada' ? 'bg-sand-50 opacity-80' : 'bg-white'}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold leading-snug">{p.supplier || p.concept}</span>
                    <InvoicePill p={p} owner={owner} />
                  </p>
                  <p className="truncate text-sm text-gable-700">{p.supplier ? p.concept : ''}{by ? `${p.supplier ? ' · ' : ''}subida por ${by.name.split(' ')[0]}` : ''}</p>
                  <p className="text-xs text-gable-700">
                    {st === 'pagada' ? `Pagada el ${formatDate(p.paid_at, 'short')}` : st === 'avisado' ? `Avisado el ${formatDate(p.paid_reported_at, 'short')}${p.paid_reported_note ? ` · «${p.paid_reported_note}»` : ''}` : p.due_date ? `Pagar antes del ${formatDate(p.due_date, 'short')}` : `Subida el ${formatDate(p.created_at, 'short')}`}
                  </p>
                </div>
                <span className="tabular shrink-0 text-right font-semibold">{formatEUR(p.total)}</span>
              </div>
              <div className={`mt-2 flex flex-wrap gap-2 ${compact ? '' : 'pl-12'}`}>
                {p.invoice_path && <button className="rounded-lg px-2.5 py-1 text-xs font-medium text-gable-800 ring-1 ring-sand-200 hover:bg-white" onClick={() => void openFile(p.invoice_path!, setLightbox)}>Ver factura</button>}
                {p.paid_proof_path && <button className="rounded-lg px-2.5 py-1 text-xs font-medium text-gable-800 ring-1 ring-sand-200 hover:bg-white" onClick={() => void openFile(p.paid_proof_path!, setLightbox)}>Ver justificante</button>}
                {owner && st === 'pendiente' && <button className="rounded-lg bg-gable-800 px-3 py-1 text-xs font-semibold text-white" onClick={() => setPaying(p)}>Ya la he pagado</button>}
                {canRemind && st === 'pendiente' && (
                  <button disabled={busy === p.id || reminded.has(p.id)} className="rounded-lg px-3 py-1 text-xs font-semibold text-clay-600 ring-1 ring-clay-500/40 hover:bg-clay-100/40 disabled:opacity-60" onClick={() => void remind(p)}>
                    {reminded.has(p.id) ? 'Reclamado ✓' : '🔔 Reclamar pago'}
                  </button>
                )}
                {canConfirm && st !== 'pagada' && (
                  <button disabled={busy === p.id} className={`rounded-lg px-3 py-1 text-xs font-semibold ${st === 'avisado' ? 'bg-emerald-600 text-white' : 'text-gable-800 ring-1 ring-sand-200'}`} onClick={() => void confirm(p)}>
                    {st === 'avisado' ? '✓ Confirmar pago' : 'Marcar como pagada'}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {paying && createPortal(<ReportPaidDialog p={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); onChanged() }} />, document.body)}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </>
  )
}

function ReportPaidDialog({ p, onClose, onDone }: { p: ClientPayment; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      let proof: string | null = null
      if (file) { const up = await prepareUpload(p.project_id, `invoices/${p.id}`, file); await uploadPrepared(up); proof = up.path }
      const { error } = await supabase.rpc('report_invoice_paid', { p_payment: p.id, p_note: note || null, p_proof_path: proof })
      if (error) throw new Error(error.message)
      onDone()
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="Avisar del pago" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="animate-rise w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 sm:rounded-3xl">
        <div>
          <h3 className="text-lg font-semibold">¿Has pagado la factura de {p.supplier || p.concept}?</h3>
          <p className="text-sm text-gable-700">{formatEUR(p.total)}. Avisaremos al equipo para que lo confirme.</p>
        </div>
        <Field label="Nota (opcional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Transferencia del 12 de diciembre" /></Field>
        <Field label="Justificante (opcional)"><input type="file" accept="image/*,application/pdf" data-testid="proof-file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Sí, la he pagado'}</Button>
        </div>
      </form>
    </div>
  )
}

/** El equipo sube una factura (foto del ticket o PDF) que paga el propietario. */
export function UploadInvoiceDialog({ projectId, onClose, onDone }: { projectId: string; onClose: () => void; onDone: () => void }) {
  const me = useAuth().session?.user.id
  const [f, setF] = useState({ supplier: '', concept: '', total: '', due: '', visible: true })
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null)
    const total = parseEURInput(f.total)
    if (!total || Number(total) <= 0) return setError('Escribe el importe total de la factura (con IVA).')
    if (!file) return setError('Adjunta la foto o el PDF de la factura.')
    setBusy(true)
    try {
      const id = crypto.randomUUID()
      const up = await prepareUpload(projectId, `invoices/${id}`, file)
      const { error } = await supabase.from('client_payments').insert({
        id, project_id: projectId, kind: 'factura', supplier: f.supplier.trim() || null, concept: f.concept.trim() || 'Factura de obra',
        amount: total, vat_pct: 0, due_date: f.due || null, client_visible: f.visible, created_by: me, invoice_path: up.path,
      })
      if (error) throw new Error(error.message)
      await uploadPrepared(up)
      onDone()
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="Subir factura" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="animate-rise max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
        <h3 className="text-lg font-semibold">🧾 Subir factura para el propietario</h3>
        <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed p-4 ${file ? 'border-gable-700 bg-gable-50' : 'border-sand-200'}`}>
          <span className="text-2xl" aria-hidden>{file ? '✅' : '📷'}</span>
          <span className="min-w-0 flex-1 text-sm"><span className="block font-medium">{file ? file.name : 'Foto del ticket o PDF'}</span><span className="text-gable-700">{file ? 'Toca para cambiarla' : 'Haz la foto o elige el fichero'}</span></span>
          <input type="file" accept="image/*,application/pdf" capture="environment" data-testid="invoice-file" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Proveedor"><Input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} placeholder="Obramat, fontanero…" /></Field>
          <Field label="Importe total (IVA incl.)"><Input inputMode="decimal" required value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} placeholder="245,30" /></Field>
        </div>
        <Field label="Concepto"><Input value={f.concept} onChange={(e) => setF({ ...f, concept: e.target.value })} placeholder="Material de fontanería para el baño" /></Field>
        <Field label="Pagar antes del (opcional)"><Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-gable-800" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} />
          <span>La paga el propietario <span className="block text-xs text-gable-700">La verá como «pendiente de abonar» y le llegará el aviso al chat.</span></span>
        </label>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Subiendo…' : 'Subir factura'}</Button>
        </div>
      </form>
    </div>
  )
}
