import { useNavigate } from 'react-router-dom'
import { Logo } from '../components/ui'
import { signInAs } from './supabase.demo'

const P1 = 'c0000000-0000-4000-8000-000000000001'
const ANA = 'a0000000-0000-4000-8000-000000000001'
const JORGE = 'a0000000-0000-4000-8000-000000000002'
const LUCIA = 'a0000000-0000-4000-8000-000000000004'

const FEATURES: { icon: string; title: string; text: string; who: string; as: string; to: string }[] = [
  { icon: '📈', title: 'Avance de la obra', text: 'Porcentaje total, fases con fechas y los hitos de cada una.', who: 'propietario', as: LUCIA, to: `/portal/${P1}` },
  { icon: '✅', title: 'Decisiones por estancia', text: 'Pendiente, en marcha o cerrado, de un vistazo. Cada tema con su chat.', who: 'propietario', as: LUCIA, to: `/portal/${P1}/temas` },
  { icon: '💬', title: 'Chat de la obra', text: 'Fotos, PDF, planos y avisos automáticos. Con salto a WhatsApp.', who: 'propietario', as: LUCIA, to: `/portal/${P1}/chat` },
  { icon: '🦺', title: 'Hoy en obra', text: 'El jefe de obra marca hitos y el avance se actualiza solo.', who: 'jefe de obra', as: JORGE, to: `/app/obras/${P1}` },
  { icon: '🧾', title: 'Facturas por abonar', text: 'Se sube el ticket de Obramat y el propietario lo ve pendiente de pago.', who: 'jefe de obra', as: JORGE, to: `/app/obras/${P1}/facturas` },
  { icon: '⚠️', title: 'Incidencias', text: 'Se abren con foto desde el móvil y se siguen hasta cerrarlas.', who: 'jefe de obra', as: JORGE, to: `/app/obras/${P1}/hilos` },
  { icon: '🔗', title: 'Invitar con un enlace', text: 'Como en Tricount: se comparte por WhatsApp y el propietario entra sin registro.', who: 'jefe de obra', as: JORGE, to: `/app/obras/${P1}/equipo` },
  { icon: '📊', title: 'Presupuesto e importación BC3', text: 'Desde Presto o Arquímedes, editable, con versiones y exportación a Excel.', who: 'arquitecta', as: ANA, to: `/app/obras/${P1}/presupuesto` },
  { icon: '💶', title: 'Pagos del contrato', text: 'Plazos, qué está pagado y facturas, con IVA.', who: 'arquitecta', as: ANA, to: `/app/obras/${P1}/pagos` },
  { icon: '📐', title: 'Planos y documentos', text: 'Planos con versiones, plan de obra, licencia y contratos.', who: 'arquitecta', as: ANA, to: `/app/obras/${P1}/planos` },
  { icon: '🧩', title: 'Nueva reforma en 2 pasos', text: '«¿Qué se va a hacer en la casa?» y se montan fases e hitos.', who: 'arquitecta', as: ANA, to: '/app/obras/nueva' },
  { icon: '🏘️', title: 'Todas las obras', text: 'Panel de la arquitecta con el estado de cada obra.', who: 'arquitecta', as: ANA, to: '/app' },
]

/** Portada de la demo: elegir con qué ojos ver Gable. */
export default function DemoStart() {
  const navigate = useNavigate()
  const go = (id: string, to: string) => { signInAs(id); setTimeout(() => navigate(to), 50) }
  const card = 'group flex w-full flex-col rounded-3xl p-6 text-left shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg sm:p-8'
  return (
    <div className="min-h-dvh bg-sand-100 px-5 py-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <Logo />
        <div className="mt-8"><span className="inline-flex rounded-full bg-gable-800 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-white">MVP · diciembre 2026</span></div>
        <h1 className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl">La obra, clara para todos.</h1>
        <p className="mt-3 max-w-2xl text-lg text-gable-700">Gable junta en un sitio el avance, las decisiones, el chat, los planos, el presupuesto y los pagos de cada reforma. El propietario entra con un enlace, sin registrarse. Elige con qué ojos quieres verla:</p>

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
              <li>· Marca hitos y el avance sube solo</li>
              <li>· Foto al chat, incidencias y facturas con un toque</li>
              <li>· Invita al propietario con un enlace</li>
            </ul>
            <span className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-clay-600 px-5 font-semibold text-white group-hover:bg-clay-500">Entrar como jefe de obra →</span>
            <span className="mt-2 text-center text-xs text-white/60">Pensado para el móvil</span>
          </button>
        </div>

        <h2 className="mt-12 font-display text-2xl font-semibold">Todo lo que incluye</h2>
        <p className="mt-1 text-gable-700">Toca cualquiera para verlo funcionando.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <button key={f.title} onClick={() => go(f.as, f.to)}
              className="group flex items-start gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-sand-200 transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sand-100 text-2xl" aria-hidden>{f.icon}</span>
              <span className="min-w-0">
                <span className="block font-semibold leading-snug">{f.title}</span>
                <span className="mt-0.5 block text-sm text-gable-700">{f.text}</span>
                <span className="mt-1.5 block text-xs font-medium text-clay-600 group-hover:underline">Ver como {f.who} →</span>
              </span>
            </button>
          ))}
        </div>

        <div className="mt-10 rounded-3xl bg-white/60 p-5 ring-1 ring-sand-200">
          <h2 className="font-semibold">Lo siguiente</h2>
          <ul className="mt-2 grid gap-1.5 text-sm text-gable-800 sm:grid-cols-2">
            <li>⏳ Certificaciones mensuales por partidas, con aprobación del propietario y PDF</li>
            <li>⏳ Diario de obra y galería de fotos por estancia</li>
            <li>⏳ WhatsApp Business: hablar el chat de la obra desde WhatsApp</li>
            <li>⏳ Publicación en Netlify con la base de datos real</li>
          </ul>
        </div>

        <p className="mt-8 text-sm text-gable-700">
          También: <button className="underline" onClick={() => go('a0000000-0000-4000-8000-000000000001', '/app')}>arquitecta (todas las obras)</button>
          {' · '}<button className="underline" onClick={() => go('a0000000-0000-4000-8000-000000000005', '/portal')}>otro propietario (vivienda unifamiliar)</button>
          {' · '}<button className="underline" onClick={() => navigate('/login')}>pantalla de acceso</button>
        </p>
        <p className="mt-2 text-xs text-gable-700/70">Demo con datos de prueba que viven en tu navegador: puedes tocarlo todo. Cambia de persona con la pestaña «Demo» del borde derecho.</p>
      </div>
    </div>
  )
}
