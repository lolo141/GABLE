import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { demoMail, openDemoLink, signInAs } from './supabase.demo'
import DemoWhatsApp from './DemoWhatsApp'

// Panel flotante solo de la demo: cambiar de usuario y ver el buzón de emails simulado.
const people = [
  { id: 'a0000000-0000-4000-8000-000000000001', name: 'Ana Ruiz', role: 'Arquitecta · dirección de reforma', to: '/app' },
  { id: 'a0000000-0000-4000-8000-000000000002', name: 'Jorge Martín', role: 'Visión jefe de reforma', to: '/app/obras/c0000000-0000-4000-8000-000000000001' },
  { id: 'a0000000-0000-4000-8000-000000000004', name: 'Lucía Fernández', role: 'Visión propietario · Ponzano', to: '/portal/c0000000-0000-4000-8000-000000000001' },
  { id: 'a0000000-0000-4000-8000-000000000005', name: 'Pablo Santos', role: 'Propietario · unifamiliar', to: '/portal' },
]

export default function DemoBar() {
  const navigate = useNavigate()
  const mails = useSyncExternalStore(demoMail.subscribe, demoMail.list)
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(0)
  const unread = mails.length - seen
  const { pathname } = useLocation()
  // Se pliega al cambiar de pantalla para no tapar la app; se abre al llegar un email nuevo.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (pathname !== '/login' && mails.length === seen) setOpen(false) }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (unread > 0) setOpen(true) }, [unread])

  if (pathname === '/demo') return null
  const go = (id: string, to: string) => { signInAs(id); setTimeout(() => navigate(to), 50) }

  return (
    <div className={`fixed z-50 text-sm ${open ? "bottom-20 right-3 w-[min(340px,calc(100vw-24px))] lg:bottom-4" : "right-0 top-1/3"}`}>
      {open ? (
        <div className="max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl ring-1 ring-sand-200">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-gable-900">Demo de Gable</p>
            <button className="min-h-8 px-2 text-gable-700 underline" onClick={() => { setOpen(false); setSeen(mails.length) }}>Ocultar</button>
          </div>
          <p className="mt-1 text-xs text-gable-700">Datos de prueba en tu navegador; se reinician al recargar.</p>
          <p className="mt-3 flex justify-between text-xs font-semibold uppercase tracking-wide text-gable-700/70">Entrar como<button className="normal-case underline" onClick={() => navigate('/demo')}>Elegir visión</button></p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {people.map((p) => (
              <button key={p.id} onClick={() => go(p.id, p.to)} className="rounded-lg bg-sand-50 p-2 text-left ring-1 ring-sand-200 hover:bg-gable-50">
                <span className="block font-medium text-gable-900">{p.name}</span>
                <span className="block text-[11px] leading-tight text-gable-700">{p.role}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-gable-700/70">Emails enviados (enlaces mágicos)</p>
          {mails.length === 0 ? (
            <p className="mt-1 text-xs text-gable-700">Aún ninguno. Invita a un cliente o pide acceso en «¿Eres cliente?».</p>
          ) : (
            <ul className="mt-1 max-h-40 space-y-2 overflow-y-auto">
              {mails.map((m) => (
                <li key={m.id} className="flex items-center gap-2 rounded-lg bg-clay-100/60 p-2">
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.to}</span><span className="block text-[11px] text-gable-700">{m.subject}</span></span>
                  <button className="rounded-md bg-gable-800 px-2 py-1.5 text-xs font-medium text-white" onClick={() => { setSeen(mails.length); const to = openDemoLink(m); setTimeout(() => navigate(to), 50) }}>Abrir enlace</button>
                </li>
              ))}
            </ul>
          )}
          <DemoWhatsApp />
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-l-xl bg-gable-800 px-2.5 py-3 font-medium text-white shadow-lg [writing-mode:vertical-rl]">
          Demo{unread > 0 && <span className="rounded-full bg-clay-500 px-1.5 text-xs">{unread}</span>}
        </button>
      )}
    </div>
  )
}
