import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Avatar, Badge, Button, Card, Field, Input } from '../components/ui'
import { formatPct } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { OrgRole, Profile } from '../lib/types'

interface Member { user_id: string; role: OrgRole; job_title: string | null; profiles: Pick<Profile, 'full_name' | 'email'> | null }

export default function Organization() {
  const { t } = useTranslation()
  const { orgs, refresh } = useAuth()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [members, setMembers] = useState<Record<string, Member[]>>({})

  useEffect(() => {
    if (!orgs.length) return
    void supabase.from('organization_members').select('org_id, user_id, role, job_title, profiles(full_name, email)')
      .in('org_id', orgs.map((o) => o.org_id))
      .then(({ data }) => {
        const by: Record<string, Member[]> = {}
        for (const m of (data as unknown as (Member & { org_id: string })[]) ?? []) (by[m.org_id] ??= []).push(m)
        setMembers(by)
      })
  }, [orgs])

  async function create(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('create_organization', { p_name: name })
    if (error) return setError(error.message)
    await refresh()
  }

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">{t('pro.org.title')}</h1>
      {orgs.map((o) => (
        <Card key={o.org_id}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{o.organizations.name}</h2>
            <Badge>{t(`enums.org_role.${o.role}`)}</Badge>
          </div>
          {(o.role === 'owner' || o.role === 'admin') && (
            <Link to="/app/organizacion/personalizar" className="mt-3 flex items-center gap-3 rounded-2xl bg-gable-50 p-3 ring-1 ring-gable-100 hover:bg-gable-100">
              <span className="text-2xl" aria-hidden>🎨</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">Personalizar Gable</span><span className="block text-sm text-gable-700">Logo y colores, portal del propietario, trabajos y fases, pagos y valores por defecto</span></span>
              <span aria-hidden>→</span>
            </Link>
          )}
          <p className="mt-1 text-sm text-gable-700">
            {[o.organizations.tax_id && `CIF ${o.organizations.tax_id}`,
              `${t('pro.project.retention')} ${formatPct(o.organizations.default_retention_pct)}`,
              `${t('pro.project.vat')} ${formatPct(o.organizations.default_vat_pct)}`].filter(Boolean).join(' · ')}
          </p>
          <h3 className="mt-5 text-sm font-semibold text-gable-700">{t('pro.org.members')}</h3>
          <ul className="mt-2 divide-y divide-sand-200">
            {(members[o.org_id] ?? []).map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 py-2">
                <Avatar name={m.profiles?.full_name || m.profiles?.email || '?'} size={32} />
                <span className="flex-1">{m.profiles?.full_name || m.profiles?.email}<span className="text-sm text-gable-700">{m.job_title ? ` · ${m.job_title}` : ''}</span></span>
                <Badge tone="gray">{t(`enums.org_role.${m.role}`)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {orgs.length === 0 && (
        <Card>
          <h2 className="font-semibold">{t('pro.org.createTitle')}</h2>
          <form onSubmit={create} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1"><Field label={t('auth.orgName')}><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field></div>
            <Button type="submit">{t('pro.org.create')}</Button>
          </form>
          {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
        </Card>
      )}
    </div>
  )
}
