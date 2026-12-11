import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { paymentState, usePayments } from '../comms/data'
import { Lightbox } from '../components/MediaImage'
import { Alert, Badge, Button, Card, Field, Input, Spinner } from '../components/ui'
import { formatDate, formatEUR, parseEURInput } from '../lib/format'
import { mediaUrl, uploadMedia } from '../lib/media'
import { supabase } from '../lib/supabase'
import type { ClientPayment } from '../lib/types'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>
const todayISO = () => new Date().toLocaleDateString('sv-SE')

/** Calendario de pagos del propietario. Lo gestiona la dirección facultativa. */
export default function ProjectPayments() {
  const { project, canEdit: isDirector } = useOutletContext<Ctx>()
  const p = project!
  const { payments, summary, reload } = usePayments(p.id)
  const [editing, setEditing] = useState<ClientPayment | 'new' | null>(null)
  const [paying, setPaying] = useState<ClientPayment | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)

  if (!payments) return <Spinner />
  const open = async (path: string) => {
    const u = await mediaUrl(path)
    if (!u) return
    if (/\.(svg|png|jpe?g|webp)$/i.test(path)) setLightbox(u)
    else window.open(u, '_blank', 'noopener')
  }
  const toggle = async (x: ClientPayment) => { await supabase.from('client_payments').update({ client_visible: !x.client_visible }).eq('id', x.id); await reload() }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Contrato (IVA incl.)', formatEUR(summary?.contract_total)], ['Cobrado', formatEUR(summary?.paid)], ['Pendiente', formatEUR(summary?.pending)],
          [Number(summary?.overdue) > 0 ? 'Vencido' : 'Próximo cobro', Number(summary?.overdue) > 0 ? formatEUR(summary?.overdue) : formatDate(summary?.next_due_date, 'short')]].map(([k, v]) => (
          <Card key={k}><p className="text-xs uppercase tracking-wide text-gable-700/70">{k}</p><p className="tabular mt-1 text-lg font-semibold">{v}</p></Card>
        ))}
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="font-semibold">Calendario de pagos del propietario</h3>
            <p className="text-sm text-gable-700">El propietario ve los pagos visibles, cuándo los pagó y su factura.{!isDirector && ' Los editan la jefa o jefe de reforma y la dirección.'}</p></div>
          {isDirector && <Button onClick={() => setEditing('new')}>+ Pago</Button>}
        </div>
        <ul className="mt-4 divide-y divide-sand-200">
          {payments.map((x) => {
            const st = paymentState(x)
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{x.concept}</p>
                  <p className="text-sm text-gable-700">
                    {formatEUR(x.amount)} + IVA {Number(x.vat_pct)} % · vence {formatDate(x.due_date, 'short')}
                    {x.invoice_number && ` · factura ${x.invoice_number}`}
                  </p>
                </div>
                <span className="tabular font-semibold">{formatEUR(x.total)}</span>
                {st === 'pagado' ? <Badge tone="green">Pagado {formatDate(x.paid_at, 'short')}</Badge> : st === 'vencido' ? <Badge tone="clay">Vencido</Badge> : <Badge tone="gray">Pendiente</Badge>}
                {!x.client_visible && <Badge tone="gray">Interno</Badge>}
                {x.invoice_path && <button className="text-sm underline" onClick={() => void open(x.invoice_path!)}>Factura</button>}
                {isDirector && (
                  <span className="flex gap-3 text-sm">
                    {!x.paid_at && <button className="font-medium text-gable-800 underline" onClick={() => setPaying(x)}>Marcar pagado</button>}
                    <button className="underline" onClick={() => setEditing(x)}>Editar</button>
                    <button className="underline" onClick={() => void toggle(x)}>{x.client_visible ? 'Ocultar' : 'Mostrar'}</button>
                  </span>
                )}
              </li>
            )
          })}
          {payments.length === 0 && <li className="py-4 text-gable-700">Aún no hay pagos. Añade el calendario pactado en el contrato (por ejemplo, 20 % a la firma).</li>}
        </ul>
      </Card>
      {editing && <PaymentEditor projectId={p.id} vat={p.vat_pct} payment={editing === 'new' ? null : editing} nextSort={payments.length}
        onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload() }} />}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
      {paying && <PaidDialog payment={paying} onClose={() => setPaying(null)} onSaved={async () => { setPaying(null); await reload() }} />}
    </div>
  )
}

function Modal({ children, onClose, onSubmit }: { children: React.ReactNode; onClose: () => void; onSubmit: (e: FormEvent) => void }) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={onSubmit} onClick={(e) => e.stopPropagation()} className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">{children}</form>
    </div>
  )
}

function PaymentEditor({ projectId, vat, payment, nextSort, onClose, onSaved }: {
  projectId: string; vat: string; payment: ClientPayment | null; nextSort: number; onClose: () => void; onSaved: () => void
}) {
  const [f, setF] = useState({
    concept: payment?.concept ?? '', amount: payment ? payment.amount.replace('.', ',') : '', vat: String(Number(payment?.vat_pct ?? vat)),
    due: payment?.due_date ?? '', visible: payment?.client_visible ?? true,
  })
  const [error, setError] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    const amount = parseEURInput(f.amount)
    if (!amount) return setError('Importe no válido. Ejemplo: 16.490,00')
    const row = { concept: f.concept.trim(), amount, vat_pct: Number(f.vat.replace(',', '.')) || 0, due_date: f.due || null, client_visible: f.visible }
    const { error } = payment
      ? await supabase.from('client_payments').update(row).eq('id', payment.id)
      : await supabase.from('client_payments').insert({ ...row, project_id: projectId, sort: nextSort })
    if (error) return setError(error.message)
    onSaved()
  }
  async function remove() {
    if (!payment) return
    await supabase.from('client_payments').update({ deleted_at: new Date().toISOString() }).eq('id', payment.id)
    onSaved()
  }
  return (
    <Modal onClose={onClose} onSubmit={save}>
      <h3 className="text-lg font-semibold">{payment ? 'Editar pago' : 'Nuevo pago'}</h3>
      <Field label="Concepto"><Input required value={f.concept} onChange={(e) => setF({ ...f, concept: e.target.value })} placeholder="Fin de instalaciones (20 %)" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Base (€, sin IVA)"><Input required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="IVA %"><Input inputMode="decimal" value={f.vat} onChange={(e) => setF({ ...f, vat: e.target.value })} /></Field>
      </div>
      <Field label="Vence"><Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-gable-800" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} />Visible para el propietario</label>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-between gap-2">
        {payment ? <Button type="button" variant="danger" onClick={() => void remove()}>Eliminar</Button> : <span />}
        <div className="flex gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar</Button></div>
      </div>
    </Modal>
  )
}

function PaidDialog({ payment, onClose, onSaved }: { payment: ClientPayment; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ date: todayISO(), number: payment.invoice_number ?? '' })
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try {
      const invoice_path = file ? (await uploadMedia(payment.project_id, `invoices/${payment.id}`, file, { compress: false })).path : payment.invoice_path
      const { error } = await supabase.from('client_payments').update({ paid_at: f.date, invoice_number: f.number.trim() || null, invoice_path }).eq('id', payment.id)
      if (error) throw new Error(error.message)
      onSaved()
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <Modal onClose={onClose} onSubmit={save}>
      <h3 className="text-lg font-semibold">Marcar como pagado</h3>
      <p className="text-sm text-gable-700">{payment.concept} · {formatEUR(payment.total)}</p>
      <Field label="Fecha de pago"><Input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="Número de factura"><Input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} placeholder="F-2026-052" /></Field>
      <Field label="Factura (PDF, opcional)"><input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>Guardar</Button></div>
    </Modal>
  )
}
