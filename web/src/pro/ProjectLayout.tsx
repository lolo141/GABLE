import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useMatch, useParams } from 'react-router-dom'
import { ChatPanel } from '../comms/ChatPanel'
import { StatusBadge } from '../components/StatusBadge'
import { Card, Spinner } from '../components/ui'
import { ShareLinkCard } from './ShareLink'
import { ChatBubble } from '../portal/ChatBubble'
import { useProject } from './useProject'

export default function ProjectLayout() {
  const { t } = useTranslation()
  const { id } = useParams()
  const ctx = useProject(id)
  const onChat = !!useMatch('/app/obras/:id/chat')
  const [sharing, setSharing] = useState(false)
  if (ctx.project === undefined) return <Spinner />
  if (ctx.project === null) return <Card>Reforma no encontrada o sin acceso.</Card>
  const p = ctx.project
  // En el inicio de la jefa de reforma el chat va en su pestaña, para dejar sitio a los bloques.
  // La jefa o jefe de reforma lleva el chat en el bocadillo de abajo a la derecha, como el propietario.
  const jefe = ctx.role === 'jefe_obra'
  const wide = onChat || jefe
  const tab = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium ${isActive ? 'border-gable-800 text-gable-900' : 'border-transparent text-gable-700/70 hover:text-gable-900'}`
  return (
    <div className={wide ? '' : 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6'}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{p.name}</h1>
          <StatusBadge status={p.status} />
          {ctx.canEdit && (
            <button onClick={() => setSharing(true)} className="ml-auto inline-flex min-h-9 items-center gap-2 rounded-lg bg-gable-800 px-3.5 text-sm font-semibold text-white transition hover:bg-gable-900">
              🔗 Invitar a la reforma
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-gable-700">{[p.code, p.address, p.city, ctx.role && t(`enums.project_role.${ctx.role}`)].filter(Boolean).join(' · ')}</p>
        <nav className="mt-5 flex gap-6 overflow-x-auto border-b border-sand-200">
          <NavLink end to={`/app/obras/${p.id}`} className={tab}>{ctx.role === 'jefe_obra' ? 'Proyecto' : t('pro.project.tabs.summary')}</NavLink>
          <NavLink to={`/app/obras/${p.id}/chat`} className={(a) => `${tab(a)} ${jefe ? 'hidden' : 'lg:hidden'}`}>Chat</NavLink>
          <NavLink to={`/app/obras/${p.id}/facturas`} className={tab}>Facturas y pagos</NavLink>
          <NavLink to={`/app/obras/${p.id}/planos`} className={tab}>Planos</NavLink>
          <NavLink to={`/app/obras/${p.id}/hilos`} className={tab}>Hilos</NavLink>
          <NavLink to={`/app/obras/${p.id}/presupuesto`} className={tab}>Presupuesto</NavLink>
          <NavLink to={`/app/obras/${p.id}/equipo`} className={tab}>{t('pro.project.tabs.team')}</NavLink>
          <NavLink to={`/portal/${p.id}`} className={tab}>{t('pro.project.tabs.clientView')} ↗</NavLink>
        </nav>
        <div className="mt-5"><Outlet context={ctx} /></div>
        {sharing && (
          <div role="dialog" aria-modal="true" aria-label="Invitar a la reforma" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setSharing(false)}>
            <div className="animate-rise w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
              <ShareLinkCard projectId={p.id} projectName={p.name} compact />
              <button className="mt-4 w-full text-sm text-gable-700 underline" onClick={() => setSharing(false)}>Cerrar</button>
            </div>
          </div>
        )}
      </div>
      {jefe && !onChat && <ChatBubble projectId={p.id} staff threadPath={(i) => `/app/obras/${p.id}/hilos/${i}`} />}
      {!wide && (
        <aside className="hidden lg:block">
          <div className="sticky top-6">
            <ChatPanel projectId={p.id} staff threadPath={(i) => `/app/obras/${p.id}/hilos/${i}`} className="h-[calc(100dvh-3rem)]" />
          </div>
        </aside>
      )}
    </div>
  )
}
