import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/ui'

/** Pantallas de acceso: a la izquierda, qué es Gable; a la derecha, el formulario. */
export function AuthShell({ title, subtitle, children, footer, aside }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[1fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-gable-800 p-10 text-white lg:flex">
        <Link to="/bienvenida" aria-label="Volver a la bienvenida"><Logo light size="xl" /></Link>
        <div className="max-w-md">{aside ?? <AsidePitch />}</div>
        <p className="text-xs text-white/50">© Gable · Hecho para reformas en España</p>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <span className="lg:hidden"><Link to="/bienvenida"><Logo /></Link></span>
          <Link to="/bienvenida" className="text-sm text-gable-700 hover:text-gable-900">← Volver</Link>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-gable-700">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-8 border-t border-sand-100 pt-5 text-sm text-gable-700">{footer}</div>}
        </div>
      </main>
    </div>
  )
}

function AsidePitch() {
  return (
    <>
      <p className="text-3xl font-semibold leading-tight">La reforma, clara para todos.</p>
      <ul className="mt-8 space-y-4 text-sm text-white/80">
        <li className="flex gap-3"><Dot />El jefe de reforma crea la reforma e invita al propietario y al equipo.</li>
        <li className="flex gap-3"><Dot />Confirma hitos y el progreso avanza solo.</li>
        <li className="flex gap-3"><Dot />Temas por estancia, chat, planos, facturas y pagos en un sitio.</li>
      </ul>
    </>
  )
}
const Dot = () => <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
