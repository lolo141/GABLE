import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useEffect } from 'react'
import { Avatar, Logo } from '../components/ui'
import { applyBrand } from '../lib/branding'
import { trialDaysLeft } from '../lib/plans'
import { useBilling } from '../lib/useBilling'

const icons = {
  projects: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
  newProject: 'M12 5v14M5 12h14',
  organization: 'M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  plan: 'M3 7h18v12H3zM3 11h18M7 15h3',
}
function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
}

export default function ProLayout() {
  const { t } = useTranslation()
  const { profile, signOut, orgs } = useAuth()
  const org = orgs[0]?.organizations
  // La app del equipo toma la marca de su empresa.
  useEffect(() => { applyBrand(org?.brand_color, org?.accent_color) }, [org?.brand_color, org?.accent_color])
  const { billing, reload } = useBilling(orgs[0]?.org_id)
  const { pathname } = useLocation()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void reload() }, [pathname])
  const left = billing ? trialDaysLeft(billing) : 0
  const banner = !billing || pathname === '/app/plan' ? null
    : !billing.ok ? (billing.plan === 'prueba' ? 'La prueba gratis ha terminado. Tus reformas siguen aquí; elige un plan para crear nuevas.' : 'Hay un problema con el pago de tu plan. Revísalo para seguir creando reformas.')
    : billing.plan === 'prueba' && left <= 5 ? `Te ${left === 1 ? 'queda 1 día' : `quedan ${left} días`} de prueba gratis.`
    : null
  const items = [
    { to: '/app', end: true, label: t('pro.nav.projects'), icon: icons.projects },
    { to: '/app/obras/nueva', end: false, label: t('pro.nav.newProject'), icon: icons.newProject },
    { to: '/app/plan', end: false, label: 'Plan', icon: icons.plan },
    { to: '/app/organizacion', end: false, label: t('pro.nav.organization'), icon: icons.organization },
    { to: '/app/perfil', end: false, label: t('pro.nav.profile'), icon: icons.profile },
  ]
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-sand-100 text-gable-900' : 'text-gable-700 hover:bg-sand-50 hover:text-gable-900'}`

  return (
    <div className="min-h-dvh bg-[#f6f6f4] lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-sand-200 bg-white p-3 lg:flex">
        <div className="px-2 py-3">{org?.settings?.logo ? <span className="flex items-center gap-2.5"><span className="rounded-lg p-1"><img src={org.settings.logo} alt="" className="h-7 max-w-[6rem] object-contain" /></span><span className="truncate text-sm font-semibold text-gable-900">{org.name}</span></span> : <Logo />}</div>
        <nav className="mt-4 flex-1 space-y-0.5">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={linkCls}><Icon d={i.icon} />{i.label}</NavLink>)}
        </nav>
        <div className="flex items-center gap-2.5 border-t border-sand-100 px-2 pt-3 text-gable-800">
          <Avatar name={profile?.full_name || profile?.email || ''} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-gable-900">{profile?.full_name || profile?.email}</p>
            <button onClick={() => void signOut()} className="text-xs text-gable-700 hover:underline">{t('common.signOut')}</button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-sand-200 bg-white px-4 py-3 lg:hidden">
        <Logo />
        <button onClick={() => void signOut()} className="text-sm text-gable-700">{t('common.signOut')}</button>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-8">
        {banner && (
          <Link to="/app/plan" className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-clay-100 px-4 py-3 text-sm text-gable-900 ring-1 ring-clay-500/30 hover:bg-clay-100/70">
            <span>{banner}</span><span className="shrink-0 font-semibold underline">Ver planes</span>
          </Link>
        )}
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-sand-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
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
