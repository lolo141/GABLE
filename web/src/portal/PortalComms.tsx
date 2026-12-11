import { useParams } from 'react-router-dom'
import { ChatPanel } from '../comms/ChatPanel'
import { DocumentsPanel } from '../comms/Documents'
import { ThreadList, ThreadView } from '../comms/Threads'
import { PaymentsWidget } from './OwnerWidgets'

export function PortalChat() {
  const { id } = useParams()
  return <div className="mx-auto max-w-3xl"><ChatPanel projectId={id!} staff={false} threadPath={(i) => `/portal/${id}/temas/${i}`} className="h-[calc(100dvh-11rem)] min-h-[420px] sm:h-[calc(100dvh-8rem)]" /></div>
}

export function PortalTopics() {
  const { id, issueId } = useParams()
  const base = `/portal/${id}/temas`
  return (
    <div className="mx-auto max-w-3xl">
      {!issueId && <><h1 className="font-display text-3xl font-semibold">Decisiones e incidencias</h1>
        <p className="mt-1 text-gable-700">Lo que el equipo te consulta (azulejos, colores, acabados) y los avisos de reforma.</p></>}
      <div className={issueId ? '' : 'mt-6'}>
        {issueId
          ? <ThreadView projectId={id!} issueId={issueId} backTo={base} canEdit={false} staff={false} />
          : <ThreadList projectId={id!} basePath={base} staff={false} clientOnly />}
      </div>
    </div>
  )
}

export function PortalDocs() {
  const { id } = useParams()
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-semibold">Planos y documentos</h1>
      <p className="mt-1 text-gable-700">Siempre la última versión que te ha compartido el equipo.</p>
      <div className="mt-6"><DocumentsPanel projectId={id!} canEdit={false} clientOnly /></div>
    </div>
  )
}

/** Facturas y pagos del propietario, en su propia sección. */
export function PortalPayments() {
  const { id } = useParams()
  return <div className="mx-auto max-w-3xl"><PaymentsWidget projectId={id!} title="Facturas y pagos" /></div>
}
