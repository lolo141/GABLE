import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Button, Field, Input } from '../components/ui'
import { authRedirect } from '../lib/redirects'
import { supabase } from '../lib/supabase'
import { AuthShell } from './AuthShell'

const DEMO = import.meta.env.VITE_DEMO === '1'

export default function Login() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'password' | 'link'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    if (mode === 'password') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      setBusy(false)
      if (error) return setError(t('auth.invalidCredentials'))
      navigate('/', { replace: true })
    } else {
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: authRedirect('/') } })
      setBusy(false)
      if (error && error.status !== 422 && error.status !== 400) return setError(t('common.error'))
      setSent(true)
    }
  }

  return (
    <AuthShell title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}
      footer={<div className="space-y-2">
        <p>{t('auth.noAccount')} <Link className="font-medium text-gable-900 underline" to="/registro">{t('auth.register')}</Link></p>
        <p><Link className="text-gable-700 underline" to="/acceso">{t('auth.clientAccessLink')}</Link></p>
      </div>}>
      {DEMO && !sent && (
        <div className="mb-5 rounded-lg bg-sand-50 p-3 text-xs text-gable-700 ring-1 ring-sand-200">
          <p><span className="font-semibold text-gable-900">Demo:</span> entra como Jorge, jefe de reforma.</p>
          <button type="button" className="mt-1 font-medium text-gable-900 underline" onClick={() => { setMode('password'); setEmail('jorge.martin@demo.gable.app'); setPassword('GableDemo2026!') }}>Rellenar sus datos</button>
        </div>
      )}
      {sent ? <Alert tone="success">{t('auth.linkSent', { email })}</Alert> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.email')}><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {mode === 'password' && (
            <Field label={t('common.password')}><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{mode === 'password' ? t('auth.login') : t('auth.sendLink')}</Button>
          <button type="button" className="w-full text-sm text-gable-700 underline" onClick={() => setMode(mode === 'password' ? 'link' : 'password')}>
            {mode === 'password' ? t('auth.magicLinkInstead') : t('auth.passwordInstead')}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
