import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'

export default function PortalHome() {
  const { t } = useTranslation()
  const [projects, setProjects] = useState<Project[] | null>(null)
  useEffect(() => {
    void supabase.from('projects').select('*').is('deleted_at', null).order('start_date', { ascending: false })
      .then(({ data }) => setProjects((data as Project[]) ?? []))
  }, [])
  if (!projects) return <Spinner />
  if (projects.length === 1) return <Navigate to={`/portal/${projects[0].id}`} replace />
  return (
    <div>
      <h1 className="font-display text-4xl font-semibold">{t('portal.myProjects')}</h1>
      {projects.length === 0 ? <p className="mt-6 text-lg text-gable-700">{t('portal.noProjects')}</p> : (
        <div className="mt-8 grid gap-4">
          {projects.map((p) => (
            <Link key={p.id} to={`/portal/${p.id}`} className="block rounded-2xl bg-white p-6 shadow-sm ring-1 ring-sand-200 transition hover:shadow-md">
              <p className="font-display text-2xl font-semibold">{p.name}</p>
              <p className="mt-1 text-gable-700">{[p.address, p.city].filter(Boolean).join(', ')}</p>
              <p className="mt-4 text-sm text-gable-700">{t('portal.estimatedEnd')}: <strong>{formatDate(p.planned_end_date)}</strong></p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
