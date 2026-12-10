import { useOutletContext, useParams } from 'react-router-dom'
import { ChatPanel } from '../comms/ChatPanel'
import { DocumentsPanel } from '../comms/Documents'
import { ThreadList, ThreadView } from '../comms/Threads'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>
const base = (id: string) => `/app/obras/${id}/hilos`

export function ProjectThreads() {
  const { project, canEdit } = useOutletContext<Ctx>()
  const { issueId } = useParams()
  const p = project!
  return issueId
    ? <ThreadView projectId={p.id} issueId={issueId} backTo={base(p.id)} canEdit={canEdit} staff />
    : <ThreadList projectId={p.id} basePath={base(p.id)} staff />
}

export function ProjectDocs() {
  const { project, canEdit } = useOutletContext<Ctx>()
  return <DocumentsPanel projectId={project!.id} canEdit={canEdit} />
}

export function ProjectChat() {
  const { project } = useOutletContext<Ctx>()
  return <ChatPanel projectId={project!.id} staff threadPath={(i) => `${base(project!.id)}/${i}`} className="h-[calc(100dvh-15rem)] min-h-[420px]" />
}
