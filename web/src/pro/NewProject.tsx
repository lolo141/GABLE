import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, Select } from '../components/ui'
import { parseEURInput } from '../lib/format'
import { inviteToProject } from '../lib/invite'
import { toE164 } from '../lib/phone'
import { supabase } from '../lib/supabase'
import type { ProjectRole, ProjectType } from '../lib/types'

const TYPES: ProjectType[] = ['reforma', 'obra_nueva', 'rehabilitacion', 'otra']

export default function NewProject() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { orgs, session, refresh } = useAuth()
  const [f, setF] = useState({
    org: orgs[0]?.org_id ?? '', name: '', type: 'reforma' as ProjectType, role: 'director' as ProjectRole,
    address: '', city: '', province: '', start: '', end: '', amount: '',
    clientName: '', clientEmail: '', clientPhone: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  if (orgs.length === 0) {
    return <Card><p>{t('pro.newProject.needOrg')}</p><Link to="/app/organizacion" className="mt-3 inline-block underline">{t('pro.org.createTitle')}</Link></Card>
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const amount = f.amount ? parseEURInput(f.amount) : '0.00'
    if (amount === null) return setError('Importe no válido. Ejemplo: 82.450,00')
    const phone = f.clientPhone ? toE164(f.clientPhone) : null
    if (f.clientPhone && !phone) return setError('Teléfono del cliente no válido.')
    setBusy(true)
    const { data: projectId, error } = await supabase.rpc('create_project', {
      p_org: f.org, p_name: f.name, p_type: f.type, p_my_role: f.role,
      p_address: f.address || null, p_city: f.city || null, p_province: f.province || null,
      p_start_date: f.start || null, p_planned_end_date: f.end || null, p_contract_amount: amount,
    })
    if (error || !projectId) { setBusy(false); return setError(error?.message ?? t('common.error')) }
    if (f.clientEmail && f.role === 'director') {
      const err = await inviteToProject({ projectId, email: f.clientEmail, role: 'cliente', fullName: f.clientName, phone, invitedBy: session!.user.id })
      if (err) console.warn('Invitación al cliente:', err)
    }
    await refresh()
    navigate(`/app/obras/${projectId}/plan`)
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-3xl font-semibold">{t('pro.newProject.title')}</h1>
      <Card className="space-y-4">
        <Field label={t('pro.newProject.name')}><Input required placeholder={t('pro.newProject.namePlaceholder')} value={f.name} onChange={set('name')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('pro.newProject.type')}>
            <Select value={f.type} onChange={set('type')}>{TYPES.map((x) => <option key={x} value={x}>{t(`enums.project_type.${x}`)}</option>)}</Select>
          </Field>
          <Field label={t('pro.newProject.myRole')}>
            <Select value={f.role} onChange={set('role')}>
              <option value="director">{t('enums.project_role.director')}</option>
              <option value="jefe_obra">{t('enums.project_role.jefe_obra')}</option>
            </Select>
          </Field>
          {orgs.length > 1 && (
            <Field label={t('pro.newProject.organization')}>
              <Select value={f.org} onChange={set('org')}>{orgs.map((o) => <option key={o.org_id} value={o.org_id}>{o.organizations.name}</option>)}</Select>
            </Field>
          )}
        </div>
        <Field label={t('pro.newProject.address')}><Input autoComplete="street-address" value={f.address} onChange={set('address')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('pro.newProject.city')}><Input value={f.city} onChange={set('city')} /></Field>
          <Field label={t('pro.newProject.province')}><Input value={f.province} onChange={set('province')} /></Field>
          <Field label={t('pro.newProject.startDate')}><Input type="date" value={f.start} onChange={set('start')} /></Field>
          <Field label={t('pro.newProject.plannedEnd')}><Input type="date" min={f.start || undefined} value={f.end} onChange={set('end')} /></Field>
        </div>
        <Field label={t('pro.newProject.contractAmount')}><Input inputMode="decimal" placeholder="82.450,00" value={f.amount} onChange={set('amount')} /></Field>
      </Card>

      {f.role === 'director' && (
        <Card className="space-y-4">
          <div>
            <h2 className="font-semibold">{t('pro.newProject.client')}</h2>
            <p className="text-sm text-gable-700">{t('pro.newProject.clientHelp')}</p>
          </div>
          <Field label={t('pro.newProject.clientName')}><Input value={f.clientName} onChange={set('clientName')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('pro.newProject.clientEmail')}><Input type="email" value={f.clientEmail} onChange={set('clientEmail')} /></Field>
            <Field label={t('pro.newProject.clientPhone')}><Input type="tel" placeholder="600 000 000" value={f.clientPhone} onChange={set('clientPhone')} /></Field>
          </div>
        </Card>
      )}

      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={() => navigate(-1)}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={busy}>{t('pro.newProject.create')}</Button>
      </div>
    </form>
  )
}
