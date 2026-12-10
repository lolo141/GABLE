import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useOutletContext } from 'react-router-dom'
import { statusLabel, useIssues, useMilestones, useProgress } from '../comms/data'
import { PhaseTimeline } from '../components/PhaseTimeline'
import { ProgressRing } from '../components/ProgressRing'
import { Alert, Badge, Button, Card, Field, Input, Select } from '../components/ui'
import { formatDate, formatEUR, formatPct } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { ProjectStatus } from '../lib/types'
import { ProjectDashboard } from '../portal/PortalProject'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>
const STATUSES: ProjectStatus[] = ['planificada', 'en_curso', 'pausada', 'finalizada', 'archivada']

export default function ProjectSummary() {
  const { role, project } = useOutletContext<Ctx>()
  // La jefa de obra ve el mismo inicio que el propietario, con sus acciones: avanzar hitos,
  // lanzar y confirmar temas, subir facturas y reclamar su pago. La dirección, el resumen completo.
  return role === 'jefe_obra' ? <ProjectDashboard projectId={project!.id} staff hideHeader /> : <DirectorSummary />
}

function DirectorSummary() {
  const { t } = useTranslation()
  const { project, reload, isDirector, canEdit } = useOutletContext<Ctx>()
  const p = project!
  const { milestones, reload: reloadMs } = useMilestones(p.id)
  const progress = useProgress(p.id, [milestones])
  const { issues } = useIssues(p.id)
  const pending = (issues ?? []).filter((i) => i.status === 'abierta' || i.status === 'en_curso')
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

  const decisions = pending.filter((i) => i.kind === 'decision')
  const incidents = pending.filter((i) => i.kind === 'incidencia')

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[auto_1fr]">
        <Card className="flex items-center gap-5">
          <ProgressRing value={progress} size={132} />
          <div>
            <p className="text-xs uppercase tracking-wide text-gable-700/70">Avance de la obra</p>
            <p className="mt-1 max-w-48 text-sm text-gable-700">Media de las fases según su peso. El propietario ve la misma cifra.</p>
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between"><h3 className="font-semibold">Pendiente</h3><Link to="hilos" className="text-sm underline">Ver hilos</Link></div>
          <ul className="mt-2 space-y-1.5">
            {[...decisions, ...incidents].slice(0, 5).map((i) => (
              <li key={i.id}><Link to={`hilos/${i.id}`} className="flex items-center gap-2 text-sm hover:underline">
                <span>{i.kind === 'decision' ? '🎨' : '⚠️'}</span><span className="min-w-0 flex-1 truncate">{i.title}</span>
                <Badge tone={i.status === 'abierta' ? 'clay' : 'neutral'}>{statusLabel(i.kind, i.status)}</Badge>
              </Link></li>
            ))}
            {pending.length === 0 && <li className="text-sm text-gable-700">Nada pendiente.</li>}
          </ul>
        </Card>
      </div>

      <Card>
        {milestones ? <PhaseTimeline milestones={milestones} projectId={p.id} editable={canEdit} onChange={() => void reloadMs()} /> : null}
        {canEdit && <Link to="plan" className="mt-4 inline-flex items-center gap-2 rounded-full bg-clay-100 px-4 py-2 text-sm font-semibold text-clay-600">🧩 {milestones?.length ? 'Añadir trabajos al plan' : 'Montar el plan: ¿qué se hace en la casa?'}</Link>}
      </Card>

      <Card>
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
    </div>
  )
}
