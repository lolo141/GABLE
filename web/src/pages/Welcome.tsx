import { Link } from 'react-router-dom'
import { Logo } from '../components/ui'

const DEMO = import.meta.env.VITE_DEMO === '1'

const STEPS = [
  { n: 1, title: 'Crea la reforma', text: 'Sube el contrato firmado y Gable monta las fases, los plazos y el calendario de pagos.' },
  { n: 2, title: 'Invita y asigna roles', text: 'Un enlace para el propietario. Al equipo le das su papel: dirección facultativa o colaborador.' },
  { n: 3, title: 'Lleva la reforma al día', text: 'Confirma hitos y el progreso avanza solo. Cierra temas, sube facturas y habla con todos en el chat.' },
]

/** Portada pública: qué es Gable y por dónde entra cada uno. */
export default function Welcome() {
  const btn = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold transition'
  return (
    <div className="min-h-dvh bg-sand-50">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link to="/login" className={`${btn} text-gable-800 hover:bg-sand-100`}>Iniciar sesión</Link>
          <Link to="/registro" className={`${btn} bg-gable-800 text-white hover:bg-gable-900`}>Crear cuenta</Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-16">
        <section className="pt-10 sm:pt-16">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-gable-700 ring-1 ring-sand-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />Bienvenido a Gable
          </span>
          <h1 className="mt-4 max-w-2xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">La reforma, clara para todos.</h1>
          <p className="mt-4 max-w-2xl text-lg text-gable-700">
            Gable lo lleva el jefe o la jefa de reforma: crea la reforma, invita al propietario y al equipo, y todos ven en un sitio el progreso, los temas pendientes, el chat, los planos y los pagos.
          </p>
        </section>

        <section className="mt-10 grid gap-4 md:grid-cols-2" aria-label="Elige cómo entrar">
          <div className="flex flex-col rounded-xl border border-sand-200 bg-white p-6">
            <p className="flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 rounded-full bg-gable-800" aria-hidden />Soy jefe o jefa de reforma</p>
            <p className="mt-2 flex-1 text-sm text-gable-700">Crea tu cuenta, da de alta tus reformas e invita a quien tenga que estar. Tú decides qué rol tiene cada persona.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/registro" className={`${btn} bg-gable-800 text-white hover:bg-gable-900`}>Crear cuenta</Link>
              <Link to="/login" className={`${btn} text-gable-800 ring-1 ring-sand-200 hover:bg-sand-50`}>Ya tengo cuenta</Link>
            </div>
          </div>
          <div className="flex flex-col rounded-xl border border-sand-200 bg-white p-6">
            <p className="flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 rounded-full bg-clay-500" aria-hidden />Me han invitado a una reforma</p>
            <p className="mt-2 flex-1 text-sm text-gable-700">Abre el enlace que te envió tu jefe de reforma por WhatsApp o email. No necesitas registrarte ni contraseña: te mandamos un enlace para entrar.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/acceso" className={`${btn} text-gable-800 ring-1 ring-sand-200 hover:bg-sand-50`}>Entrar con mi email</Link>
            </div>
          </div>
        </section>

        <section className="mt-14">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gable-700/80">Cómo funciona</h2>
          <ol className="mt-4 grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-xl border border-sand-200 bg-white p-5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sand-100 text-xs font-semibold text-gable-800">{s.n}</span>
                <p className="mt-3 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-gable-700">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {DEMO && (
          <p className="mt-10 text-sm text-gable-700">¿Solo quieres mirar? <Link to="/demo" className="font-medium text-gable-900 underline">Ver la demo con datos de ejemplo →</Link></p>
        )}
      </main>
    </div>
  )
}
