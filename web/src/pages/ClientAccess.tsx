import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Field, Input, Logo } from '../components/ui'
import { authRedirect } from '../lib/redirects'
import { supabase } from '../lib/supabase'

// Acceso del cliente: solo magic link. No se crean cuentas desde aquí (solo por invitación),
// y la respuesta es la misma exista o no el email, para no revelar quién es cliente.
export default function ClientAccess() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: authRedirect('/portal') } })
    setBusy(false)
    setSent(true)
  }

  return (
    <div className="flex min-h-dvh flex-col bg-sand-50">
      <header className="px-6 py-5"><Logo /></header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-20">
        <h1 className="font-display text-4xl font-semibold leading-tight">{t('auth.clientAccessTitle')}</h1>
        <p className="mt-3 text-lg text-gable-700">{t('auth.clientAccessSubtitle')}</p>
        <div className="mt-8">
          {sent ? <Alert tone="success">{t('auth.linkSent', { email })}</Alert> : (
            <form onSubmit={submit} className="space-y-4">
              <Field label={t('common.email')}><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
              <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('auth.sendLink')}</Button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
