import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useIssues, useMilestones, useProgress, useTasks } from '../comms/data'
import { Avatar, Spinner } from '../components/ui'
import { useProjectPeople } from '../lib/profiles'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'
import { DecisionsWidget, PaymentsWidget, ProgressWidget, WeekWidget } from './OwnerWidgets'
import { ownerBlocks, useProjectBranding } from '../lib/branding'

/**
 * Inicio del propietario en cuatro bloques:
 * progreso (arriba izq.), decisiones con chat (arriba dcha.), pagos (abajo izq.) y esta semana (abajo dcha.).
 */
export default function PortalProject() {
  const { id } = useParams()
  return <ProjectDashboard projectId={id} />
}

/**
 * El mismo inicio para el propietario y para la jefa de reforma. Con `staff`, además:
 * avanzar hitos de cada fase, lanzar y confirmar temas, subir facturas y reclamar su pago.
 */
export function ProjectDashboard({ projectId: id, staff = false, hideHeader = false }: { projectId: string | undefined; staff?: boolean; hideHeader?: boolean }) {
  const { t } = useTranslation()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const { milestones, reload: reloadMs } = useMilestones(id, !staff)
  const { issues, reload } = useIssues(id, !staff)
  const people = useProjectPeople(id)
  const { tasks } = useTasks(id)
  const progress = useProgress(id, [milestones])
  // Al marcar un hito, la fase se recalcula en la base de datos: recargamos fases y %.
  useEffect(() => { void reloadMs() }, [tasks, reloadMs])
  const brand = useProjectBranding(id)
  // En pantalla grande los bloques llenan lo que queda de ventana: todo de un vistazo, scroll dentro de cada uno.
  const gridRef = useRef<HTMLDivElement>(null)
  const [gridH, setGridH] = useState<number | null>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const el = gridRef.current
      if (!el || !window.matchMedia('(min-width: 1024px)').matches) { setGridH(null); return }
      const top = el.getBoundingClientRect().top + window.scrollY
      setGridH(Math.max(520, window.innerHeight - top - 20))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [project, brand?.welcome])

  useEffect(() => {
    if (!id) return
    void supabase.from('projects').select('*').eq('id', id).maybeSingle().then(({ data }) => setProject((data as Project) ?? null))
  }, [id])

  if (project === undefined) return <Spinner />
  if (project === null) return <p className="text-lg">{t('portal.noProjects')}</p>
  // Quien gestiona la reforma (la crea, invita y la lleva día a día) es la jefa o jefe de reforma.
  const manager = Object.values(people).find((p) => p.role === 'jefe_obra') ?? Object.values(people).find((p) => p.role === 'director')

  return (
    <div>
      {!hideHeader && <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-gable-700/70">{[project.city, t(`enums.project_type.${project.type}`)].filter(Boolean).join(' · ')}</p>
          <h1 className="mt-1 text-xl font-semibold leading-tight tracking-tight sm:text-2xl">{project.name}</h1>
          {project.current_phase && <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-sand-200 bg-white px-2.5 py-0.5 text-xs text-gable-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />Ahora: <strong className="font-medium text-gable-900">{project.current_phase}</strong></p>}
        </div>
        {manager && (
          <div className="flex items-center gap-2.5 rounded-xl border border-sand-200 bg-white px-3 py-2">
            <Avatar name={manager.name} size={32} />
            <p className="text-xs leading-tight text-gable-700">Reforma gestionada por<br /><strong className="text-sm font-semibold text-gable-900">{manager.name}</strong> · {manager.role === 'jefe_obra' ? 'Jefe de reforma' : 'Dirección'}</p>
          </div>
        )}
      </div>}

      {brand?.welcome && <p className="mt-3 max-w-3xl whitespace-pre-line rounded-2xl bg-white px-4 py-2.5 text-sm text-gable-800 shadow-sm ring-1 ring-sand-200">{brand.welcome}</p>}

      {(() => {
        // Arriba, a todo lo ancho, el progreso; debajo el resto en dos columnas que llenan la pantalla.
        // En «Proyecto» solo van el progreso y los temas pendientes; pagos y facturas tienen su propia sección.
        const blocks = ownerBlocks(brand).filter((b) => b.visible && (b.key === 'progreso' || b.key === 'decisiones'))
        const prog = blocks.find((b) => b.key === 'progreso')
        const rest = blocks.filter((b) => b.key !== 'progreso')
        return (
          <div ref={gridRef} style={gridH ? { height: gridH } : undefined} className={`mt-5 grid grid-cols-1 gap-4 ${prog && rest.length ? 'lg:grid-rows-[auto_minmax(0,1fr)]' : 'lg:auto-rows-[minmax(0,1fr)]'} ${rest.length > 1 ? 'lg:grid-cols-2' : ''}`}>
            {prog && <div id="progreso" className={`min-h-0 scroll-mt-4 ${rest.length > 1 ? 'lg:col-span-2' : ''}`}><ProgressWidget staff={staff} title={prog.title} project={project} milestones={milestones ?? []} progress={progress} tasks={tasks} /></div>}
            {rest.length > 0 && (
              <div id="temas" className={`grid min-h-0 scroll-mt-4 grid-cols-1 gap-4 lg:auto-rows-[minmax(0,1fr)] ${rest.length > 1 ? 'lg:col-span-2 lg:grid-cols-2' : ''}`}>
                {rest.map((b) => {
                  if (b.key === 'decisiones') return <DecisionsWidget key={b.key} staff={staff} title={b.title} projectId={project.id} projectName={project.name} topics={issues ?? []} people={people} onChanged={() => void reload()} />
                  if (b.key === 'pagos') return <PaymentsWidget key={b.key} staff={staff} title={b.title} projectId={project.id} />
                  return <WeekWidget key={b.key} title={b.title} projectId={project.id} people={people} />
                })}
              </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}
