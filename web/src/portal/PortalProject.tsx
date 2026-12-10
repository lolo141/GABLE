import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { Avatar, Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Project, ProjectMember } from '../lib/types'
import { ProgressRing } from './ProgressRing'

export default function PortalProject() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const [team, setTeam] = useState<ProjectMember[]>([])

  useEffect(() => {
    if (!id) return
    void supabase.from('projects').select('*').eq('id', id).maybeSingle().then(({ data }) => setProject((data as Project) ?? null))
    void supabase.from('project_members').select('project_id, user_id, role, org_id, profiles!project_members_user_id_fkey(id, full_name, email, phone_e164)')
      .eq('project_id', id).in('role', ['director', 'jefe_obra'])
      .then(({ data }) => setTeam((data as unknown as ProjectMember[]) ?? []))
  }, [id])

  if (project === undefined) return <Spinner />
  if (project === null) return <p className="text-lg">{t('portal.noProjects')}</p>
  // El % de avance real llega en la fase (c) desde una función agregada; hasta entonces, pendiente.
  const progress: number | null = null

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gable-800 p-6 text-white sm:p-10">
        <p className="text-sm uppercase tracking-widest text-white/60">{[project.city, t(`enums.project_type.${project.type}`)].filter(Boolean).join(' · ')}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-4xl">{project.name}</h1>
        <div className="mt-8 flex flex-col items-center gap-8 sm:flex-row">
          <div className="rounded-full bg-sand-50 p-2"><ProgressRing value={progress} /></div>
          <dl className="grid w-full gap-5">
            <div><dt className="text-sm text-white/60">{t('portal.currentPhase')}</dt><dd className="text-xl font-medium">{project.current_phase ?? '—'}</dd></div>
            <div><dt className="text-sm text-white/60">{t('portal.nextMilestone')}</dt>
              <dd className="text-xl font-medium">{project.next_milestone ?? '—'}{project.next_milestone_date && <span className="block text-base text-white/70">{formatDate(project.next_milestone_date)}</span>}</dd></div>
            <div><dt className="text-sm text-white/60">{t('portal.estimatedEnd')}</dt><dd className="text-xl font-medium">{formatDate(project.planned_end_date)}</dd></div>
          </dl>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 ring-1 ring-sand-200">
        <h2 className="font-display text-xl font-semibold">{t('portal.latestNews')}</h2>
        <p className="mt-2 text-gable-700">{t('portal.noNews')}</p>
      </section>

      {team.length > 0 && (
        <section className="rounded-2xl bg-white p-6 ring-1 ring-sand-200">
          <h2 className="font-display text-xl font-semibold">{t('portal.yourTeam')}</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {team.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3">
                <Avatar name={m.profiles?.full_name || '?'} size={44} />
                <div><p className="font-medium">{m.profiles?.full_name}</p><p className="text-sm text-gable-700">{t(`enums.project_role.${m.role}`)}</p></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
