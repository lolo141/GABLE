import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useIssues, useMilestones, useProgress, useTasks } from '../comms/data'
import { Avatar, Spinner } from '../components/ui'
import { useProjectPeople } from '../lib/profiles'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'
import { DecisionsWidget, PaymentsWidget, ProgressWidget, WeekWidget } from './OwnerWidgets'

/**
 * Inicio del propietario en cuatro bloques:
 * progreso (arriba izq.), decisiones con chat (arriba dcha.), pagos (abajo izq.) y esta semana (abajo dcha.).
 */
export default function PortalProject() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const { milestones } = useMilestones(id, true)
  const progress = useProgress(id)
  const { issues, reload } = useIssues(id, true)
  const people = useProjectPeople(id)
  const { tasks } = useTasks(id)

  useEffect(() => {
    if (!id) return
    void supabase.from('projects').select('*').eq('id', id).maybeSingle().then(({ data }) => setProject((data as Project) ?? null))
  }, [id])

  if (project === undefined) return <Spinner />
  if (project === null) return <p className="text-lg">{t('portal.noProjects')}</p>
  const team = Object.values(people).filter((p) => p.role === 'director' || p.role === 'jefe_obra')

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-gable-700/70">{[project.city, t(`enums.project_type.${project.type}`)].filter(Boolean).join(' · ')}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold leading-tight sm:text-4xl">{project.name}</h1>
          {project.current_phase && <p className="mt-1 text-gable-700">Ahora: <strong className="text-gable-900">{project.current_phase}</strong></p>}
        </div>
        {team.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">{team.map((p) => <span key={p.id} className="rounded-full ring-2 ring-sand-50"><Avatar name={p.name} size={36} /></span>)}</div>
            <p className="text-xs leading-tight text-gable-700">{team.map((p) => p.name.split(' ')[0]).join(' y ')}<br />tu equipo</p>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProgressWidget project={project} milestones={milestones ?? []} progress={progress} tasks={tasks} />
        <DecisionsWidget projectId={project.id} projectName={project.name} topics={issues ?? []} people={people} onChanged={() => void reload()} />
        <PaymentsWidget projectId={project.id} />
        <WeekWidget projectId={project.id} milestones={milestones ?? []} people={people} />
      </div>
    </div>
  )
}
