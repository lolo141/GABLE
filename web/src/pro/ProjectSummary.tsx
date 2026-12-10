import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useOutletContext } from 'react-router-dom'
import { Alert, Button, Card, Field, Input, Select } from '../components/ui'
import { formatDate, formatEUR, formatPct } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { ProjectStatus } from '../lib/types'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>
const STATUSES: ProjectStatus[] = ['planificada', 'en_curso', 'pausada', 'finalizada', 'archivada']

export default function ProjectSummary() {
  const { t } = useTranslation()
  const { project, reload, isDirector } = useOutletContext<Ctx>()
  const p = project!
  const [editing, setEditing] = useState(false)
  const [f, setF] = useState({
    status: p.status, current_phase: p.current_phase ?? '', next_milestone: p.next_milestone ?? '',
    next_milestone_date: p.next_milestone_date ?? '', start_date: p.start_date ?? '', planned_end_date: p.planned_end_date ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  async function save(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.from('projects').update({
      status: f.status, current_phase: f.current_phase || null, next_milestone: f.next_milestone || null,
      next_milestone_date: f.next_milestone_date || null, start_date: f.start_date || null, planned_end_date: f.planned_end_date || null,
    }).eq('id', p.id)
    if (error) return setError(error.message)
    setEditing(false); await reload()
  }

  const rows: [string, string][] = [
    [t('pro.project.phase'), p.current_phase ?? t('common.notSet')],
    [t('pro.project.nextMilestone'), p.next_milestone ? `${p.next_milestone} · ${formatDate(p.next_milestone_date)}` : t('common.notSet')],
    [t('pro.project.dates'), `${formatDate(p.start_date)} → ${formatDate(p.planned_end_date)}`],
    [t('pro.project.amount'), formatEUR(p.contract_amount)],
    [t('pro.project.retention'), formatPct(p.retention_pct)],
    [t('pro.project.vat'), formatPct(p.vat_pct)],
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        {editing ? (
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('pro.project.status')}>
                <Select value={f.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s} value={s}>{t(`enums.project_status.${s}`)}</option>)}</Select>
              </Field>
              <Field label={t('pro.project.phase')}><Input value={f.current_phase} onChange={set('current_phase')} /></Field>
              <Field label={t('pro.project.nextMilestone')}><Input value={f.next_milestone} onChange={set('next_milestone')} /></Field>
              <Field label="Fecha del hito"><Input type="date" value={f.next_milestone_date} onChange={set('next_milestone_date')} /></Field>
              <Field label={t('pro.newProject.startDate')}><Input type="date" value={f.start_date} onChange={set('start_date')} /></Field>
              <Field label={t('pro.newProject.plannedEnd')}><Input type="date" value={f.planned_end_date} onChange={set('planned_end_date')} /></Field>
            </div>
            {error && <Alert tone="error">{error}</Alert>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
              <Button type="submit">{t('common.save')}</Button>
            </div>
          </form>
        ) : (
          <>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k}><dt className="text-xs uppercase tracking-wide text-gable-700/70">{k}</dt><dd className="tabular mt-0.5 font-medium">{v}</dd></div>
              ))}
            </dl>
            {isDirector && <Button variant="secondary" className="mt-6" onClick={() => setEditing(true)}>{t('pro.project.edit')}</Button>}
          </>
        )}
      </Card>
      <Card className="bg-gable-50 text-sm text-gable-800">{t('pro.project.modulesSoon')}</Card>
    </div>
  )
}
