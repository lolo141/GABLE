import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { InvoiceList, UploadInvoiceDialog, useInvoices } from '../comms/Invoices'
import { Button, Spinner } from '../components/ui'
import { formatEUR } from '../lib/format'
import { useProjectPeople } from '../lib/profiles'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>

/** Facturas de reforma que paga el propietario: el equipo las sube y confirma los pagos. */
export default function ProjectInvoices() {
  const { project, canEdit } = useOutletContext<Ctx>()
  const p = project!
  const { invoices, summary, reload } = useInvoices(p.id)
  const people = useProjectPeople(p.id)
  const [uploading, setUploading] = useState(false)
  if (!invoices) return <Spinner />
  const tile = (label: string, n: number | undefined, total: string | undefined, cls: string) => (
    <div className={`rounded-2xl p-3 ${cls}`}>
      <p className="text-xs font-medium">{label}</p>
      <p className="tabular text-lg font-semibold">{formatEUR(total ?? 0)}</p>
      <p className="text-xs opacity-80">{n ?? 0} factura{n === 1 ? '' : 's'}</p>
    </div>
  )
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Facturas que paga el propietario</h2>
          <p className="text-sm text-gable-700">Material, gremios, compras de reforma… Súbelas y le llega el aviso como «pendiente de abonar».</p>
        </div>
        <Button onClick={() => setUploading(true)}>🧾 Subir factura</Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {tile('Pendiente de abonar', summary?.pending_count, summary?.pending_total, 'bg-clay-500 text-white')}
        {tile('Avisado, por confirmar', summary?.reported_count, summary?.reported_total, 'bg-amber-100 text-amber-900')}
        {tile('Pagadas', summary?.paid_count, summary?.paid_total, 'bg-emerald-100 text-emerald-900')}
      </div>
      {invoices.length === 0
        ? <p className="rounded-2xl bg-white p-6 text-center text-gable-700 ring-1 ring-sand-200">Aún no hay facturas. Haz una foto al ticket de la compra y súbela aquí.</p>
        : <InvoiceList invoices={invoices} people={people} canConfirm={canEdit} onChanged={() => void reload()} />}
      {uploading && <UploadInvoiceDialog projectId={p.id} onClose={() => setUploading(false)} onDone={() => { setUploading(false); void reload() }} />}
    </div>
  )
}
