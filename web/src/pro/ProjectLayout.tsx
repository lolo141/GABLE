import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useParams } from 'react-router-dom'
import { StatusBadge } from '../components/StatusBadge'
import { Card, Spinner } from '../components/ui'
import { useProject } from './useProject'

export default function ProjectLayout() {
  const { t } = useTranslation()
  const { id } = useParams()
  const ctx = useProject(id)
  if (ctx.project === undefined) return <Spinner />
  if (ctx.project === null) return <Card>Obra no encontrada o sin acceso.</Card>
  const p = ctx.project
  const tab = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-medium ${isActive ? 'border-gable-800 text-gable-900' : 'border-transparent text-gable-700/70 hover:text-gable-900'}`
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold">{p.name}</h1>
        <StatusBadge status={p.status} />
      </div>
      <p className="mt-1 text-sm text-gable-700">{[p.code, p.address, p.city, ctx.role && t(`enums.project_role.${ctx.role}`)].filter(Boolean).join(' · ')}</p>
      <nav className="mt-6 flex gap-6 overflow-x-auto border-b border-sand-200">
        <NavLink end to={`/app/obras/${p.id}`} className={tab}>{t('pro.project.tabs.summary')}</NavLink>
        <NavLink to={`/app/obras/${p.id}/equipo`} className={tab}>{t('pro.project.tabs.team')}</NavLink>
        <NavLink to={`/portal/${p.id}?vista_previa=1`} className={tab}>{t('pro.project.tabs.clientView')} ↗</NavLink>
      </nav>
      <div className="mt-6"><Outlet context={ctx} /></div>
    </div>
  )
}
