import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Logo } from '../components/ui'
import { ChatBubble } from './ChatBubble'

const icons = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  chat: 'M4 4h16v12H7l-3 3z',
  topics: 'M12 3a9 9 0 1 0 4.5 16.8L21 21l-1.2-4.5A9 9 0 0 0 12 3zm-1 5h2v5h-2zm0 6h2v2h-2z',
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
  const items = id ? [
    { to: `/portal/${id}`, label: t('portal.nav.home'), icon: icons.home, end: true },
    { to: `/portal/${id}/chat`, label: 'Chat', icon: icons.chat, end: false },
    { to: `/portal/${id}/temas`, label: 'Decisiones', icon: icons.topics, end: false },
    { to: `/portal/${id}/planos`, label: 'Planos', icon: icons.docs, end: false },
  ] : []
  return (
    <div className="min-h-dvh bg-sand-50 pb-24 sm:pb-10">
      {preview && (
        <div className="sticky top-0 z-20 flex items-center justify-between bg-clay-600 px-4 py-2 text-sm text-white">
          <span>{t('portal.preview')}</span>
          <Link to={id ? `/app/obras/${id}` : '/app'} className="underline">{t('common.back')}</Link>
        </div>
      )}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link to="/portal"><Logo /></Link>
        <nav className="hidden gap-1 sm:flex">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => `rounded-full px-3.5 py-2 text-sm font-medium ${isActive ? 'bg-gable-800 text-white' : 'text-gable-800 hover:bg-white'}`}>{i.label}</NavLink>
          ))}
        </nav>
        {!preview && <button onClick={() => void signOut()} className="text-sm text-gable-700 underline">{t('common.signOut')}</button>}
      </header>
      <main className="mx-auto max-w-6xl px-5"><Outlet /></main>
      {id && !onChat && <ChatBubble projectId={id} />}
      {id && (
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-sand-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${isActive ? 'text-gable-900' : 'text-gable-700/60'}`}>
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d={i.icon} /></svg>{i.label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
