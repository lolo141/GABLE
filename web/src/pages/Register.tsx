import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Button, Field, Input } from '../components/ui'
import { authRedirect } from '../lib/redirects'
import { supabase } from '../lib/supabase'
import { AuthShell } from './AuthShell'

export default function Register() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', orgName: '', taxId: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checkEmail, setCheckEmail] = useState(false)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    // La organización se crea en el primer inicio de sesión (AuthProvider) a partir de estos metadatos,
    // así funciona igual con y sin confirmación de email.
    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        emailRedirectTo: authRedirect('/app'),
        data: { full_name: form.fullName, org_name: form.orgName, org_tax_id: form.taxId || null },
      },
    })
    setBusy(false)
    if (error) return setError(error.message)
    if (data.session) navigate('/app', { replace: true })
    else setCheckEmail(true)
  }

  return (
    <AuthShell title={t('auth.registerTitle')} subtitle="Luego creas tu primera reforma e invitas al propietario y al equipo."
      footer={<p>{t('auth.haveAccount')} <Link className="font-medium text-gable-900 underline" to="/login">{t('auth.login')}</Link></p>}>
      {checkEmail ? <Alert tone="success">{t('auth.checkEmail')}</Alert> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('auth.fullName')}><Input required autoComplete="name" value={form.fullName} onChange={set('fullName')} /></Field>
          <Field label={t('auth.orgName')}><Input required autoComplete="organization" value={form.orgName} onChange={set('orgName')} /></Field>
          <Field label={`${t('auth.orgTaxId')} (${t('common.optional')})`}><Input value={form.taxId} onChange={set('taxId')} /></Field>
          <Field label={t('common.email')}><Input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></Field>
          <Field label={t('common.password')}><Input type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('auth.register')}</Button>
          <p className="text-center text-xs text-gable-700">¿Te han invitado a una reforma? No necesitas cuenta: <Link className="underline" to="/acceso">entra con tu email</Link>.</p>
        </form>
      )}
    </AuthShell>
  )
}
