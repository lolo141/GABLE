import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card, Field, Input } from '../components/ui'
import { toE164 } from '../lib/phone'
import { supabase } from '../lib/supabase'

export default function ProfilePage() {
  const { t } = useTranslation()
  const { profile, refresh } = useAuth()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone_e164 ?? '')
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const e164 = phone ? toE164(phone) : null
    if (phone && !e164) return setMsg({ tone: 'error', text: 'Teléfono no válido.' })
    const { error } = await supabase.from('profiles').update({ full_name: name, phone_e164: e164 }).eq('id', profile!.id)
    if (error) return setMsg({ tone: 'error', text: error.message.includes('unique') ? 'Ese teléfono ya está en uso.' : error.message })
    setMsg({ tone: 'success', text: t('pro.profile.saved') })
    await refresh()
  }

  return (
    <form onSubmit={save} className="mx-auto max-w-lg space-y-6">
      <h1 className="font-display text-3xl font-semibold">{t('pro.profile.title')}</h1>
      <Card className="space-y-4">
        <Field label={t('common.email')}><Input value={profile?.email ?? ''} disabled /></Field>
        <Field label={t('common.name')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('common.phone')} hint="Lo usaremos para identificarte cuando envíes fotos por WhatsApp (fase f).">
          <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Button type="submit">{t('common.save')}</Button>
      </Card>
    </form>
  )
}
