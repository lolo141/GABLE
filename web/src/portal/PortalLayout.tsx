import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useMatch, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Logo } from '../components/ui'

export default function PortalLayout() {
  const { t } = useTranslation()
  const id = useMatch('/portal/:id')?.params.id
  const [params] = useSearchParams()
  const { signOut, isProfessional } = useAuth()
  const preview = params.get('vista_previa') === '1' && isProfessional
  const items = [
    { to: id ? `/portal/${id}` : '/portal', label: t('portal.nav.home'), soon: false },
    { to: '#', label: t('portal.nav.news'), soon: true },
    { to: '#', label: t('portal.nav.photos'), soon: true },
    { to: '#', label: t('portal.nav.money'), soon: true },
  ]
  return (
    <div className="min-h-dvh bg-sand-50 pb-24 sm:pb-10">
      {preview && (
        <div className="sticky top-0 z-20 flex items-center justify-between bg-clay-600 px-4 py-2 text-sm text-white">
          <span>{t('portal.preview')}</span>
          <Link to={`/app/obras/${id}`} className="underline">{t('common.back')}</Link>
        </div>
      )}
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
        <Link to="/portal"><Logo /></Link>
        {!preview && <button onClick={() => void signOut()} className="text-sm text-gable-700 underline">{t('common.signOut')}</button>}
      </header>
      <main className="mx-auto max-w-3xl px-5"><Outlet /></main>
      {id && (
        <nav className="fixed inset-x-0 bottom-0 grid grid-cols-4 border-t border-sand-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
          {items.map((i) => i.soon ? (
            <span key={i.label} className="flex min-h-16 flex-col items-center justify-center text-xs text-gable-700/40">{i.label}<span className="text-[10px]">{t('portal.soon')}</span></span>
          ) : (
            <NavLink key={i.label} to={i.to} end className="flex min-h-16 items-center justify-center text-xs font-semibold text-gable-800">{i.label}</NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
