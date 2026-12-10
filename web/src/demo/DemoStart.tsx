import { useNavigate } from 'react-router-dom'
import { Logo } from '../components/ui'
import { signInAs } from './supabase.demo'

const P1 = 'c0000000-0000-4000-8000-000000000001'

/** Portada de la demo: elegir con qué ojos ver Gable. */
export default function DemoStart() {
  const navigate = useNavigate()
  const go = (id: string, to: string) => { signInAs(id); setTimeout(() => navigate(to), 50) }
  const card = 'group flex w-full flex-col rounded-3xl p-6 text-left shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg sm:p-8'
  return (
    <div className="min-h-dvh bg-sand-100 px-5 py-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <Logo />
        <h1 className="mt-8 font-display text-4xl font-semibold leading-tight sm:text-5xl">¿Cómo quieres ver la obra?</h1>
        <p className="mt-3 max-w-xl text-lg text-gable-700">Misma obra, dos visiones: la del propietario, que solo quiere saber cómo va y decidir; y la del jefe de obra, que trabaja con el móvil a pie de obra.</p>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <button className={`${card} bg-white ring-sand-200`} onClick={() => go('a0000000-0000-4000-8000-000000000004', `/portal/${P1}`)}>
            <span className="text-4xl">🏠</span>
            <span className="mt-4 text-xs font-semibold uppercase tracking-widest text-clay-600">Visión propietario</span>
            <span className="mt-1 font-display text-2xl font-semibold">Lucía · su piso en Ponzano 42</span>
            <ul className="mt-4 space-y-1.5 text-gable-800">
              <li>· Cuánto va la obra y cuándo acaba</li>
              <li>· Lo que tiene que decidir (azulejos, colores…)</li>
              <li>· Chat con el equipo, fotos y planos</li>
            </ul>
            <span className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-gable-800 px-5 font-semibold text-white group-hover:bg-gable-700">Entrar como propietario →</span>
            <span className="mt-2 text-center text-xs text-gable-700">Sin contraseña: entra con un enlace mágico</span>
          </button>

          <button className={`${card} bg-gable-800 text-white ring-gable-800`} onClick={() => go('a0000000-0000-4000-8000-000000000002', `/app/obras/${P1}`)}>
            <span className="text-4xl">🦺</span>
            <span className="mt-4 text-xs font-semibold uppercase tracking-widest text-clay-500">Visión jefe de obra</span>
            <span className="mt-1 font-display text-2xl font-semibold">Jorge · a pie de obra</span>
            <ul className="mt-4 space-y-1.5 text-white/85">
              <li>· Foto al chat e incidencias con un toque</li>
              <li>· Avance de las fases de hoy en +10 %</li>
              <li>· Lo que espera del propietario</li>
            </ul>
            <span className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-clay-600 px-5 font-semibold text-white group-hover:bg-clay-500">Entrar como jefe de obra →</span>
            <span className="mt-2 text-center text-xs text-white/60">Pensado para el móvil</span>
          </button>
        </div>

        <p className="mt-8 text-sm text-gable-700">
          También: <button className="underline" onClick={() => go('a0000000-0000-4000-8000-000000000001', '/app')}>arquitecta (dirección de obra, todas las obras)</button>
          {' · '}<button className="underline" onClick={() => go('a0000000-0000-4000-8000-000000000005', '/portal')}>otro propietario (vivienda unifamiliar)</button>
          {' · '}<button className="underline" onClick={() => navigate('/login')}>pantalla de acceso</button>
        </p>
        <p className="mt-2 text-xs text-gable-700/70">Demo con datos de prueba en tu navegador. Puedes cambiar de visión en cualquier momento con la pestaña «Demo» del borde derecho.</p>
      </div>
    </div>
  )
}
