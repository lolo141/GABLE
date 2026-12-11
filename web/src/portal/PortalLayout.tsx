import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar, Logo } from '../components/ui'
import { useProjectPeople } from '../lib/profiles'
import { useProjectBranding } from '../lib/branding'
import { ChatBubble } from './ChatBubble'

const icons = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  chat: 'M4 4h16v12H7l-3 3z',
  docs: 'M6 2h9l5 5v15H6zM14 3v5h5',
  pay: 'M3 6h18v12H3zM3 10h18M7 15h4',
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
  const { signOut, profile } = useAuth()
  // Un profesional que abre el portal lo ve "como cliente": solo lo compartido.
  const preview = usePortalPreview(id)
  const people = useProjectPeople(id)
  const brand = useProjectBranding(id, true)
  const jefe = Object.values(people).find((p) => p.role === 'jefe_obra') ?? Object.values(people).find((p) => p.role === 'director')
  // Arriba, en este orden: el proyecto, el chat con el jefe de obra y los planos.
  const items = id ? [
    { to: `/portal/${id}`, label: 'Proyecto', icon: icons.home, end: true },
    { to: `/portal/${id}/chat`, label: jefe ? `Chat con ${jefe.name.split(' ')[0]}` : 'Chat con el jefe de obra', icon: icons.chat, end: false },
    { to: `/portal/${id}/pagos`, label: 'Facturas y pagos', icon: icons.pay, end: false },
    { to: `/portal/${id}/planos`, label: 'Planos', icon: icons.docs, end: false },
  ] : []
  // Dentro de «Proyecto»: atajos a sus dos bloques.
  const sub = [{ hash: 'progreso', label: 'Progreso de obra' }, { hash: 'temas', label: 'Temas pendientes' }]
  const navigate = useNavigate()
  const goTo = (hash: string) => {
    if (!id) return
    navigate(`/portal/${id}`)
    setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }
  // Aspecto de panel SaaS: tipografía sin serifa en todo el portal (también en ventanas emergentes).
  useEffect(() => {
    const r = document.documentElement.style
    r.setProperty('--font-display', 'var(--font-sans)')
    return () => { r.removeProperty('--font-display') }
  }, [])
  const me = profile?.full_name || profile?.email || ''
  return (
    <div className="min-h-dvh bg-[#f6f6f4] pb-24 lg:pb-0 lg:pl-60">
      {/* Barra lateral (pantalla grande) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sand-200 bg-white lg:flex">
        <Link to="/portal" className="flex h-14 items-center gap-2.5 border-b border-sand-100 px-5">
          {brand?.logo ? <><img src={brand.logo} alt="" className="h-7 max-w-[6rem] object-contain" /><span className="truncate text-sm font-semibold text-gable-900">{brand.org_name}</span></> : <Logo />}
        </Link>
        <p className="px-5 pb-1 pt-5 text-[11px] font-medium uppercase tracking-wider text-gable-700/60">Tu obra</p>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="Secciones de la obra">
          {items.map((i, k) => (
            <div key={i.to}>
              <NavLink to={i.to} end={i.end}
                className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-sand-100 text-gable-900' : 'text-gable-700 hover:bg-sand-50 hover:text-gable-900'}`}>
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden><path d={i.icon} /></svg>{i.label}
              </NavLink>
              {k === 0 && (
                <ul className="mb-1 ml-[1.15rem] mt-0.5 border-l border-sand-200 pl-3">
                  {sub.map((x) => (
                    <li key={x.hash}><button onClick={() => goTo(x.hash)} className="w-full rounded-md px-2 py-1.5 text-left text-[13px] text-gable-700 hover:bg-sand-50 hover:text-gable-900">{x.label}</button></li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2.5 border-t border-sand-100 px-4 py-3">
          <Avatar name={me} size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-gable-900">{me}</p>
            {!preview && <button onClick={() => void signOut()} className="text-xs text-gable-700 hover:underline">{t('common.signOut')}</button>}
          </div>
        </div>
      </aside>

      {preview && (
        <div className="sticky top-0 z-20 flex items-center justify-between bg-clay-600 px-4 py-2 text-sm text-white">
          <span>{t('portal.preview')}</span>
          <Link to={id ? `/app/obras/${id}` : '/app'} className="underline">{t('common.back')}</Link>
        </div>
      )}

      {/* Cabecera (móvil y tableta) */}
      <header className="border-b border-sand-200 bg-white px-4 pt-3 lg:hidden">
        <div className="flex items-center justify-between">
          <Link to="/portal">{brand?.logo ? <span className="flex items-center gap-2"><img src={brand.logo} alt="" className="h-7 max-w-[6rem] object-contain" /><span className="text-sm font-semibold">{brand.org_name}</span></span> : <Logo />}</Link>
          {!preview && <button onClick={() => void signOut()} className="text-sm text-gable-700">{t('common.signOut')}</button>}
        </div>
        {items.length > 0 && (
          <nav className="-mb-px mt-2 flex gap-5 overflow-x-auto" aria-label="Secciones de la obra">
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end}
                className={({ isActive }) => `whitespace-nowrap border-b-2 py-2.5 text-sm font-medium ${isActive ? 'border-gable-800 text-gable-900' : 'border-transparent text-gable-700'}`}>
                {i.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-[90rem] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-6"><Outlet /></main>
      {id && !onChat && <ChatBubble projectId={id} />}
    </div>
  )
}
