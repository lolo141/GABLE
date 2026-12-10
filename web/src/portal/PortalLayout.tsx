import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Logo } from '../components/ui'
import { useProjectPeople } from '../lib/profiles'
import { useProjectBranding } from '../lib/branding'
import { ChatBubble } from './ChatBubble'

const icons = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  chat: 'M4 4h16v12H7l-3 3z',
  docs: 'M6 2h9l5 5v15H6zM14 3v5h5',
}

export function usePortalPreview(projectId: string | undefined) {
  const { isProfessional, projectRoles } = useAuth()
  const role = projectRoles.find((r) => r.project_id === projectId)?.role
  return isProfessional && role !== 'cliente'
}

export default function PortalLayout() {
  const { t } = useTranslation()
  const id = useMatch('/portal/:id/*')?.params.id
  const onChat = !!useMatch('/portal/:id/chat')
  const { signOut } = useAuth()
  // Un profesional que abre el portal lo ve "como cliente": solo lo compartido.
  const preview = usePortalPreview(id)
  const people = useProjectPeople(id)
  const brand = useProjectBranding(id, true)
  const jefe = Object.values(people).find((p) => p.role === 'jefe_obra') ?? Object.values(people).find((p) => p.role === 'director')
  // Arriba, en este orden: el proyecto, el chat con el jefe de obra y los planos.
  const items = id ? [
    { to: `/portal/${id}`, label: 'Proyecto', icon: icons.home, end: true },
    { to: `/portal/${id}/chat`, label: jefe ? `Chat con ${jefe.name.split(' ')[0]}` : 'Chat con el jefe de obra', icon: icons.chat, end: false },
    { to: `/portal/${id}/planos`, label: 'Planos', icon: icons.docs, end: false },
  ] : []
  return (
    <div className="min-h-dvh bg-sand-50 pb-24">
      {preview && (
        <div className="sticky top-0 z-20 flex items-center justify-between bg-clay-600 px-4 py-2 text-sm text-white">
          <span>{t('portal.preview')}</span>
          <Link to={id ? `/app/obras/${id}` : '/app'} className="underline">{t('common.back')}</Link>
        </div>
      )}
      <header className="mx-auto max-w-6xl px-5 pt-5">
        <div className="flex items-center justify-between gap-4">
          <Link to="/portal">{brand?.logo ? <span className="flex items-center gap-2.5"><img src={brand.logo} alt="" className="h-9 max-w-[8rem] object-contain" /><span className="font-display text-lg font-semibold leading-tight text-gable-900">{brand.org_name}</span></span> : <Logo />}</Link>
          {!preview && <button onClick={() => void signOut()} className="text-sm text-gable-700 underline">{t('common.signOut')}</button>}
        </div>
        {items.length > 0 && (
          <nav className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-sand-200 sm:mx-auto sm:max-w-xl" aria-label="Secciones de la obra">
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end}
                className={({ isActive }) => `flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-center text-sm font-semibold leading-tight transition ${isActive ? 'bg-gable-800 text-white' : 'text-gable-800 hover:bg-sand-50'}`}>
                <svg viewBox="0 0 24 24" className="hidden h-4 w-4 shrink-0 sm:block" fill="currentColor" aria-hidden><path d={i.icon} /></svg>{i.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <div className="h-6" />
      <main className="mx-auto max-w-6xl px-5"><Outlet /></main>
      {id && !onChat && <ChatBubble projectId={id} />}
    </div>
  )
}
