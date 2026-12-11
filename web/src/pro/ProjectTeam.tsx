import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useOutletContext } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Avatar, Badge, Button, Card, Field, Input, Select, Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { inviteToProject, sendAccessLink } from '../lib/invite'
import { toE164 } from '../lib/phone'
import { supabase } from '../lib/supabase'
import type { Invitation, ProjectMember, ProjectRole } from '../lib/types'
import { ShareLinkCard } from './ShareLink'
import type { useProject } from './useProject'

type Ctx = ReturnType<typeof useProject>
const ROLES: ProjectRole[] = ['director', 'jefe_obra', 'colaborador', 'cliente']

export default function ProjectTeam() {
  const { t } = useTranslation()
  const { project, canEdit } = useOutletContext<Ctx>()
  const isDirector = canEdit // gestiona la reforma: jefa o jefe de reforma (y la dirección)
  const { session } = useAuth()
  const p = project!
  const [members, setMembers] = useState<ProjectMember[] | null>(null)
  const [invites, setInvites] = useState<Invitation[]>([])
  const [form, setForm] = useState({ email: '', fullName: '', phone: '', role: 'cliente' as ProjectRole })
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      supabase.from('project_members').select('project_id, user_id, role, org_id, profiles!project_members_user_id_fkey(id, full_name, email, phone_e164)').eq('project_id', p.id),
      supabase.from('project_invitations').select('*').eq('project_id', p.id).is('accepted_at', null).order('created_at', { ascending: false }),
    ])
    setMembers((m.data as unknown as ProjectMember[]) ?? [])
    setInvites((i.data as Invitation[]) ?? [])
  }, [p.id])
  useEffect(() => { void load() }, [load])

  async function invite(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    const phone = form.phone ? toE164(form.phone) : null
    if (form.phone && !phone) return setMsg({ tone: 'error', text: 'Teléfono no válido.' })
    setBusy(true)
    const err = await inviteToProject({ projectId: p.id, email: form.email, role: form.role, fullName: form.fullName, phone, invitedBy: session!.user.id })
    setBusy(false)
    if (err) return setMsg({ tone: 'error', text: err })
    setMsg({ tone: 'success', text: t('pro.team.sent', { email: form.email }) })
    setForm({ email: '', fullName: '', phone: '', role: form.role })
    await load()
  }

  /** La jefa o el jefe de reforma decide el papel de cada persona en la reforma. */
  async function changeRole(userId: string, role: ProjectRole) {
    const { error } = await supabase.from('project_members').update({ role, org_id: role === 'cliente' ? null : p.org_id }).eq('project_id', p.id).eq('user_id', userId)
    setMsg(error ? { tone: 'error', text: 'No se ha podido cambiar el rol.' } : { tone: 'success', text: `Rol cambiado a ${t(`enums.project_role.${role}`)}.` })
    await load()
  }

  async function remove(userId: string) {
    await supabase.from('project_members').delete().eq('project_id', p.id).eq('user_id', userId)
    await load()
  }
  async function cancelInvite(id: string) {
    await supabase.from('project_invitations').delete().eq('id', id)
    await load()
  }

  if (!members) return <Spinner />
  const ordered = [...members].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role))

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-6 lg:col-span-3">
        <Card>
          <h2 className="font-semibold">{t('pro.team.title')}</h2>
          {isDirector && <p className="mt-1 text-sm text-gable-700">Tú invitas a cada persona y decides su rol en la reforma.</p>}
          <ul className="mt-4 divide-y divide-sand-200">
            {ordered.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 py-3">
                <Avatar name={m.profiles?.full_name || m.profiles?.email || '?'} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.profiles?.full_name || m.profiles?.email}</p>
                  <p className="truncate text-sm text-gable-700">{[m.profiles?.email, m.profiles?.phone_e164].filter(Boolean).join(' · ')}</p>
                </div>
                {isDirector && m.user_id !== session?.user.id ? (
                  <select aria-label={`Rol de ${m.profiles?.full_name || m.profiles?.email}`} value={m.role} onChange={(e) => void changeRole(m.user_id, e.target.value as ProjectRole)}
                    className="rounded-lg border border-sand-200 bg-white px-2 py-1.5 text-sm">
                    {ROLES.map((r) => <option key={r} value={r}>{t(`enums.project_role.${r}`)}</option>)}
                  </select>
                ) : <Badge tone={m.role === 'cliente' ? 'clay' : 'neutral'}>{t(`enums.project_role.${m.role}`)}</Badge>}
                {m.org_id && m.org_id !== p.org_id && <Badge tone="gray">{t('pro.team.externalOrg')}</Badge>}
                {isDirector && m.user_id !== session?.user.id && (
                  <Button variant="danger" onClick={() => void remove(m.user_id)}>{t('pro.team.remove')}</Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
        {invites.length > 0 && (
          <Card>
            <h2 className="font-semibold">{t('pro.team.pending')}</h2>
            <ul className="mt-4 divide-y divide-sand-200">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{i.full_name || i.email}</p>
                    <p className="text-sm text-gable-700">{t(`enums.project_role.${i.role}`)} · {t('pro.team.invitedOn', { date: formatDate(i.created_at, 'short') })}</p>
                  </div>
                  {isDirector && <>
                    <Button variant="secondary" onClick={() => void sendAccessLink(i.email, i.role === 'cliente' ? '/portal' : '/app')}>{t('pro.team.resend')}</Button>
                    <Button variant="danger" onClick={() => void cancelInvite(i.id)}>{t('common.cancel')}</Button>
                  </>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <div className="space-y-6 lg:col-span-2">
        {canEdit && <ShareLinkCard projectId={p.id} projectName={p.name} />}
        {isDirector ? (
          <Card>
            <h2 className="font-semibold">{t('pro.team.inviteTitle')}</h2>
            <p className="mt-1 text-sm text-gable-700">O invita a alguien concreto y le llega su enlace por email.</p>
            <form onSubmit={invite} className="mt-4 space-y-4">
              <Field label={t('pro.team.role')}>
                <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as ProjectRole })}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`enums.project_role.${r}`)}</option>)}
                </Select>
              </Field>
              <Field label={t('common.name')}><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
              <Field label={t('common.email')}><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label={`${t('common.phone')} (${t('common.optional')})`}><Input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
              <Button type="submit" className="w-full" disabled={busy}>{t('pro.team.invite')}</Button>
            </form>
          </Card>
        ) : !canEdit && <Alert>{t('pro.team.onlyDirector')}</Alert>}
      </div>
    </div>
  )
}
