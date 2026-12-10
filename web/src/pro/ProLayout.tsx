import { useTranslation } from 'react-i18next'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useEffect } from 'react'
import { Avatar, Logo } from '../components/ui'
import { applyBrand } from '../lib/branding'

const icons = {
  projects: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
  newProject: 'M12 5v14M5 12h14',
  organization: 'M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
}
function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
}

export default function ProLayout() {
  const { t } = useTranslation()
  const { profile, signOut, orgs } = useAuth()
  const org = orgs[0]?.organizations
  // La app del equipo toma la marca de su empresa.
  useEffect(() => { applyBrand(org?.brand_color, org?.accent_color) }, [org?.brand_color, org?.accent_color])
  const items = [
    { to: '/app', end: true, label: t('pro.nav.projects'), icon: icons.projects },
    { to: '/app/obras/nueva', end: false, label: t('pro.nav.newProject'), icon: icons.newProject },
    { to: '/app/organizacion', end: false, label: t('pro.nav.organization'), icon: icons.organization },
    { to: '/app/perfil', end: false, label: t('pro.nav.profile'), icon: icons.profile },
  ]
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/5 hover:text-white'}`

  return (
    <div className="min-h-dvh bg-sand-100 lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-gable-900 p-4 lg:flex">
        <div className="px-2 py-3">{org?.settings?.logo ? <span className="flex items-center gap-2.5"><span className="rounded-lg bg-white p-1"><img src={org.settings.logo} alt="" className="h-7 max-w-[6rem] object-contain" /></span><span className="truncate font-display text-lg font-semibold text-white">{org.name}</span></span> : <Logo light />}</div>
        <nav className="mt-6 flex-1 space-y-1">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={linkCls}><Icon d={i.icon} />{i.label}</NavLink>)}
        </nav>
        <div className="flex items-center gap-3 rounded-lg p-2 text-white/80">
          <Avatar name={profile?.full_name || profile?.email || ''} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{profile?.full_name || profile?.email}</p>
            <button onClick={() => void signOut()} className="text-xs text-white/60 underline">{t('common.signOut')}</button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-10 flex items-center justify-between bg-gable-900 px-4 py-3 lg:hidden">
        <Logo light />
        <button onClick={() => void signOut()} className="text-sm text-white/70">{t('common.signOut')}</button>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-8">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-sand-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {items.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end}
            className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-gable-800' : 'text-gable-700/60'}`}>
            <Icon d={i.icon} />{i.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
