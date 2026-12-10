import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { statusLabel, useDocuments, useIssues, useMilestones, useProgress } from '../comms/data'
import { MediaImage } from '../components/MediaImage'
import { PhaseTimeline } from '../components/PhaseTimeline'
import { ProgressRing } from '../components/ProgressRing'
import { Avatar, Badge, Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Project, ProjectMember } from '../lib/types'

export default function PortalProject() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const [team, setTeam] = useState<ProjectMember[]>([])
  const [lastMsgs, setLastMsgs] = useState<ChatMessage[]>([])
  const { milestones } = useMilestones(id, true)
  const progress = useProgress(id)
  const { issues } = useIssues(id, true)
  const { docs } = useDocuments(id, true)

  useEffect(() => {
    if (!id) return
    void supabase.from('projects').select('*').eq('id', id).maybeSingle().then(({ data }) => setProject((data as Project) ?? null))
    void supabase.from('project_members').select('project_id, user_id, role, org_id, profiles!project_members_user_id_fkey(id, full_name, email, phone_e164)')
      .eq('project_id', id).in('role', ['director', 'jefe_obra'])
      .then(({ data }) => setTeam((data as unknown as ProjectMember[]) ?? []))
    void supabase.from('chat_messages').select('*').eq('project_id', id).is('deleted_at', null).order('created_at', { ascending: false })
      .then(({ data }) => setLastMsgs(((data as ChatMessage[]) ?? []).slice(0, 3)))
  }, [id])

  if (project === undefined) return <Spinner />
  if (project === null) return <p className="text-lg">{t('portal.noProjects')}</p>
  const pendingDecisions = (issues ?? []).filter((i) => i.kind === 'decision' && (i.status === 'abierta' || i.status === 'en_curso'))
  const openIssues = (issues ?? []).filter((i) => i.kind === 'incidencia' && (i.status === 'abierta' || i.status === 'en_curso'))
  const photos = lastMsgs.filter((m) => m.photo_path)
  const names = Object.fromEntries(team.map((m) => [m.user_id, m.profiles?.full_name?.split(' ')[0] ?? '']))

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

      {pendingDecisions.length > 0 && (
        <section className="rounded-2xl bg-clay-100 p-6">
          <h2 className="font-display text-xl font-semibold">Te necesitamos</h2>
          <p className="text-gable-800">El equipo espera tu opinión para seguir a tiempo.</p>
          <ul className="mt-4 space-y-2">
            {pendingDecisions.map((i) => (
              <li key={i.id}>
                <Link to={`temas/${i.id}`} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
                  {i.photo_path ? <MediaImage path={i.photo_path} className="h-14 w-14 rounded-lg" /> : <span className="text-2xl">🎨</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{i.title}</span>
                    <span className="block text-sm text-gable-700">{statusLabel(i.kind, i.status)}{i.due_date && ` · antes del ${formatDate(i.due_date)}`}</span>
                  </span>
                  <span className="text-gable-700">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {milestones && milestones.length > 0 && (
        <section className="rounded-2xl bg-white p-6 ring-1 ring-sand-200">
          <PhaseTimeline milestones={milestones} projectId={project.id} variant="client" />
        </section>
      )}

      <section className="rounded-2xl bg-white p-6 ring-1 ring-sand-200">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{t('portal.latestNews')}</h2>
          <Link to="chat" className="text-sm font-medium underline">Abrir chat</Link>
        </div>
        {lastMsgs.length === 0 ? <p className="mt-2 text-gable-700">{t('portal.noNews')}</p> : (
          <>
            {photos.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">{photos.map((m) => <MediaImage key={m.id} path={m.photo_path!} className="aspect-square w-full rounded-lg" />)}</div>
            )}
            <ul className="mt-3 space-y-2">
              {[...lastMsgs].reverse().filter((m) => m.body).map((m) => (
                <li key={m.id} className="text-[15px]"><strong>{(m.author_id && names[m.author_id]) || 'Tú'}:</strong> <span className="text-gable-800">{m.body}</span></li>
              ))}
            </ul>
          </>
        )}
        {openIssues.length > 0 && (
          <Link to="temas" className="mt-4 flex items-center gap-2 rounded-lg bg-sand-100 p-3 text-sm">
            <span>⚠️</span><span className="flex-1">{openIssues.length === 1 ? `Aviso en curso: ${openIssues[0].title}` : `${openIssues.length} avisos de obra en curso`}</span><span>→</span>
          </Link>
        )}
      </section>

      {docs && docs.length > 0 && (
        <section className="rounded-2xl bg-white p-6 ring-1 ring-sand-200">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Planos y documentos</h2>
            <Link to="planos" className="text-sm font-medium underline">Ver todos</Link>
          </div>
          <ul className="mt-3 space-y-2">
            {docs.slice(0, 3).map((d) => (
              <li key={d.id} className="flex items-center gap-2"><span>{d.category === 'plano' ? '📐' : '📄'}</span><span className="flex-1 truncate">{d.title}</span>
                {(d.document_versions?.[0]?.version_no ?? 1) > 1 && <Badge>v{d.document_versions?.[0]?.version_no}</Badge>}</li>
            ))}
          </ul>
        </section>
      )}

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
