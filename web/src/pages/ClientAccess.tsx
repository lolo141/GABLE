import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Alert, Button, Field, Input } from '../components/ui'
import { authRedirect } from '../lib/redirects'
import { supabase } from '../lib/supabase'
import { AuthShell } from './AuthShell'

// Acceso del propietario e invitados: solo magic link. No se crean cuentas desde aquí (solo por invitación),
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
    <AuthShell title={t('auth.clientAccessTitle')} subtitle={t('auth.clientAccessSubtitle')}
      aside={<>
        <p className="text-3xl font-semibold leading-tight">Tu reforma, sin perderte nada.</p>
        <ul className="mt-8 space-y-4 text-sm text-white/80">
          <li>Tu jefe de reforma te ha dado acceso a la reforma.</li>
          <li>Verás cuánto va, lo que tienes que decidir, el chat, los planos y los pagos.</li>
          <li>No hay que registrarse: entras siempre con un enlace a tu email.</li>
        </ul>
      </>}
      footer={<p>¿Eres jefe de reforma? <Link className="font-medium text-gable-900 underline" to="/login">Inicia sesión</Link></p>}>
      {sent ? (
        <Alert tone="success">{t('auth.linkSent', { email })}</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.email')}><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="el email con el que te invitaron" /></Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('auth.sendLink')}</Button>
          <p className="text-center text-xs text-gable-700">Si no te llega, pide a tu jefe de reforma que te reenvíe la invitación.</p>
        </form>
      )}
    </AuthShell>
  )
}
