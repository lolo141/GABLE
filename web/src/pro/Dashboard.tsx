import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { StatusBadge } from '../components/StatusBadge'
import { Button, Card, Spinner } from '../components/ui'
import { formatDate, formatEUR } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Project, ProjectStatus } from '../lib/types'

export default function Dashboard() {
  const { t } = useTranslation()
  const { projectRoles, profile } = useAuth()
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('all')

  useEffect(() => {
    void supabase.from('projects').select('*').is('deleted_at', null).order('created_at', { ascending: false })
      .then(({ data }) => setProjects((data as Project[]) ?? []))
  }, [])

  if (!projects) return <Spinner />
  const roleOf = (id: string) => projectRoles.find((r) => r.project_id === id)?.role
  const statuses = Array.from(new Set(projects.map((p) => p.status)))
  const visible = filter === 'all' ? projects : projects.filter((p) => p.status === filter)

  if (projects.length === 0) return <FirstSteps name={profile?.full_name?.split(' ')[0]} />

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{t('pro.dashboard.title')}</h1>
        <Link to="/app/obras/nueva"><Button>+ {t('pro.nav.newProject')}</Button></Link>
      </div>

      {statuses.length > 1 && (
        <div className="mt-4 flex gap-2 overflow-x-auto">
          {(['all', ...statuses] as const).map((s) => (
            <button key={s} onClick={() => setFilter(s)}
              className={`rounded-full px-3 py-1 text-sm ${filter === s ? 'bg-gable-800 text-white' : 'bg-white ring-1 ring-sand-200'}`}>
              {s === 'all' ? t('pro.dashboard.filterAll') : t(`enums.project_status.${s}`)}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <Card className="mt-6 text-center text-gable-700">{t('pro.dashboard.empty')}</Card>
      ) : (
        <>
          {/* Móvil y tablet: tarjetas */}
          <div className="mt-6 grid gap-3 md:hidden">
            {visible.map((p) => (
              <Link key={p.id} to={`/app/obras/${p.id}`} className="block rounded-xl bg-white p-4 ring-1 ring-sand-200 active:bg-sand-50">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{p.name}</p><StatusBadge status={p.status} />
                </div>
                <p className="mt-1 text-sm text-gable-700">{[p.city, roleOf(p.id) && t(`enums.project_role.${roleOf(p.id)}`)].filter(Boolean).join(' · ')}</p>
                <div className="mt-3 flex justify-between text-sm"><span className="tabular">{formatEUR(p.contract_amount)}</span><span>{formatDate(p.planned_end_date, 'short')}</span></div>
              </Link>
            ))}
          </div>
          {/* Escritorio: tabla densa */}
          <div className="mt-6 hidden overflow-hidden rounded-xl bg-white ring-1 ring-sand-200 md:block">
            <table className="w-full text-sm">
              <thead className="bg-sand-50 text-left text-xs uppercase tracking-wide text-gable-700">
                <tr>
                  <th className="px-4 py-3">Reforma</th><th className="px-4 py-3">{t('pro.project.status')}</th>
                  <th className="px-4 py-3 text-right">{t('pro.dashboard.amount')}</th><th className="px-4 py-3">{t('pro.dashboard.progress')}</th>
                  <th className="px-4 py-3">{t('pro.dashboard.openIssues')}</th><th className="px-4 py-3">{t('pro.dashboard.nextCertification')}</th>
                  <th className="px-4 py-3">{t('pro.dashboard.end')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-200">
                {visible.map((p) => (
                  <tr key={p.id} className="hover:bg-sand-50">
                    <td className="px-4 py-3">
                      <Link to={`/app/obras/${p.id}`} className="font-medium text-gable-900 hover:underline">{p.name}</Link>
                      <p className="text-xs text-gable-700">{[p.code, p.city, roleOf(p.id) && t(`enums.project_role.${roleOf(p.id)}`)].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="tabular px-4 py-3 text-right">{formatEUR(p.contract_amount)}</td>
                    <td className="px-4 py-3 text-gable-700/60" title={t('pro.dashboard.comingSoon')}>—</td>
                    <td className="px-4 py-3 text-gable-700/60" title={t('pro.dashboard.comingSoon')}>—</td>
                    <td className="px-4 py-3 text-gable-700/60" title={t('pro.dashboard.comingSoon')}>—</td>
                    <td className="px-4 py-3">{formatDate(p.planned_end_date, 'short')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

/** Primera vez del jefe de reforma: todavía no tiene reformas. */
function FirstSteps({ name }: { name?: string }) {
  const steps = [
    { title: 'Crea tu primera reforma', text: 'Sube el contrato firmado y Gable monta las fases, los plazos y los pagos. Tú quedas como jefe de reforma.', action: <Link to="/app/obras/nueva"><Button>Crear reforma</Button></Link> },
    { title: 'Invita y asigna roles', text: 'Desde la reforma, en Equipo: un enlace para el propietario y, para el equipo, el papel de cada uno (dirección facultativa, colaborador).' },
    { title: 'Lleva la reforma al día', text: 'Confirma hitos para que avance el progreso, cierra temas pendientes y sube facturas. El propietario lo ve al momento.' },
  ]
  return (
    <div className="mx-auto max-w-2xl py-4">
      <p className="text-sm font-medium text-emerald-700">Bienvenido a Gable{name ? `, ${name}` : ''}</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Empecemos por tu primera reforma</h1>
      <p className="mt-2 text-gable-700">Tú gestionas la reforma: la creas, invitas a quien tenga que estar y decides qué rol tiene cada persona.</p>
      <ol className="mt-8 space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-xl border border-sand-200 bg-white p-5">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${i === 0 ? 'bg-gable-800 text-white' : 'bg-sand-100 text-gable-800'}`}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-gable-700">{s.text}</p>
              {s.action && <div className="mt-4">{s.action}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
