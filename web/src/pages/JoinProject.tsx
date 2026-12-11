import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { toE164 } from '../lib/phone'
import { Alert, Avatar, Button, Field, Input, Logo } from '../components/ui'
import type { JoinInfo } from '../lib/joinLink'
import { authRedirect } from '../lib/redirects'
import { supabase } from '../lib/supabase'

/**
 * Página del enlace de la reforma (como en Tricount). Sin sesión: nombre + email y le llega un
 * magic link; al abrirlo ya está dentro. Con sesión: se une con un toque.
 */
export default function JoinProject() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { session, profile, projectRoles, refresh, signOut } = useAuth()
  const [info, setInfo] = useState<JoinInfo | null | undefined>(undefined)
  const [form, setForm] = useState({ name: '', email: '', phone: '', wa: true })
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void supabase.rpc('join_link_info', { p_code: code }).then(({ data }) => setInfo((data as JoinInfo) ?? null))
  }, [code])

  const target = (pid: string) => (info?.role === 'cliente' ? `/portal/${pid}` : `/app/obras/${pid}`)
  const already = info && projectRoles.some((r) => r.project_id === info.project_id)

  async function request(e: FormEvent) {
    e.preventDefault()
    const phone = form.phone ? toE164(form.phone) : null
    if (form.phone && !phone) return setError('El móvil no parece válido.')
    setBusy(true); setError(null)
    const { data, error } = await supabase.rpc('join_link_request', { p_code: code, p_name: form.name, p_email: form.email })
    if (error) { setError(error.message); setBusy(false); return }
    const { error: e2 } = await supabase.auth.signInWithOtp({
      email: form.email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: authRedirect(target(data as string)), data: { full_name: form.name.trim(), ...(phone && form.wa ? { wa_phone: phone } : {}) } },
    })
    setBusy(false)
    if (e2) setError(e2.message); else setSent(form.email.trim())
  }

  async function joinNow() {
    setBusy(true); setError(null)
    const phone = form.phone ? toE164(form.phone) : null
    if (form.phone && !phone) { setError('El móvil no parece válido.'); setBusy(false); return }
    const { data, error } = await supabase.rpc('join_with_link', { p_code: code, p_name: profile?.full_name || null })
    if (error) { setError(error.message); setBusy(false); return }
    if (info?.role === 'cliente' && form.wa && (phone || profile?.phone_e164)) await supabase.rpc('set_whatsapp_opt_in', { p_on: true, p_phone: phone })
    await refresh()
    navigate(target(data as string), { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-sand-50">
      <header className="px-6 py-5"><Logo /></header>
      <main className="mx-auto w-full max-w-md flex-1 px-6 pb-20">
        {info === undefined ? <div className="mt-10 h-64 animate-pulse rounded-3xl bg-sand-100" /> : info === null ? (
          <div className="mt-10 rounded-3xl bg-white p-6 ring-1 ring-sand-200">
            <h1 className="font-display text-3xl font-semibold">Este enlace ya no funciona</h1>
            <p className="mt-2 text-gable-700">Puede que lo hayan cambiado. Pide a tu arquitecta o a tu jefe de reforma que te lo envíe de nuevo.</p>
          </div>
        ) : (
          <div className="animate-rise mt-6">
            <div className="rounded-3xl bg-gable-800 p-6 text-white shadow-lg">
              <p className="text-sm text-white/70">{info.invited_by} te invita a seguir la reforma</p>
              <h1 className="mt-1 font-display text-3xl font-semibold leading-tight">{info.project_name}</h1>
              {info.city && <p className="mt-1 text-white/80">📍 {info.city}</p>}
              {info.members.length > 0 && (
                <div className="mt-5 flex items-center gap-3">
                  <div className="flex -space-x-2">{info.members.slice(0, 5).map((m, i) => <span key={i} className="rounded-full ring-2 ring-gable-800"><Avatar name={m} /></span>)}</div>
                  <p className="text-sm text-white/80">{info.members.slice(0, 3).join(', ')}{info.members.length > 3 ? ` y ${info.members.length - 3} más` : ''} ya están dentro</p>
                </div>
              )}
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-2 text-sm text-gable-800">
              {['📈 Avance de la reforma', '💬 Chat con el equipo', '✅ Decisiones por estancia', '🧾 Pagos y facturas'].map((x) => (
                <li key={x} className="rounded-2xl bg-white px-3 py-2.5 ring-1 ring-sand-200">{x}</li>
              ))}
            </ul>

            <div className="mt-6 rounded-3xl bg-white p-5 ring-1 ring-sand-200">
              {already ? (
                <>
                  <p className="font-semibold">Ya estás en esta reforma.</p>
                  <Button size="lg" className="mt-4 w-full" onClick={() => navigate(target(info.project_id), { replace: true })}>Entrar</Button>
                  <button className="mt-3 w-full text-sm text-gable-700 underline" onClick={() => void signOut()}>No soy yo, entrar con otro email</button>
                </>
              ) : session ? (
                <>
                  <p className="font-semibold">Entrarás como {profile?.full_name || session.user.email}</p>
                  {info.role === 'cliente' && (
                    <div className="mt-3 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
                      {!profile?.phone_e164 && <Field label="Tu móvil (WhatsApp)"><Input type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="600 123 456" /></Field>}
                      <label className="mt-2 flex items-start gap-2 text-sm text-gable-800">
                        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-600" checked={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.checked })} />
                        <span>Recibir los avisos por WhatsApp{profile?.phone_e164 ? ` (${profile.phone_e164})` : ''} y responder desde allí.</span>
                      </label>
                    </div>
                  )}
                  <Button size="lg" className="mt-4 w-full" disabled={busy} onClick={() => void joinNow()}>{busy ? 'Uniéndote…' : 'Unirme a la reforma'}</Button>
                  <button className="mt-3 w-full text-sm text-gable-700 underline" onClick={() => void signOut()}>No soy yo, entrar con otro email</button>
                </>
              ) : sent ? (
                <Alert tone="success">
                  <strong>¡Listo! Revisa tu email.</strong> Te hemos enviado un enlace a {sent}. Ábrelo en este móvil y entras directamente en la reforma, sin contraseñas.
                </Alert>
              ) : (
                <form onSubmit={request} className="space-y-4">
                  <p className="font-semibold">¿Quién eres?</p>
                  <Field label="Tu nombre"><Input required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Marta García" /></Field>
                  <Field label="Tu email"><Input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
{info.role === 'cliente' && (
                    <div className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
                      <Field label="Tu móvil (WhatsApp)"><Input type="tel" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="600 123 456" /></Field>
                      <label className="mt-2 flex items-start gap-2 text-sm text-gable-800">
                        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-600" checked={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.checked })} />
                        <span>Quiero recibir los avisos de la reforma por WhatsApp y responder desde allí.</span>
                      </label>
                    </div>
                  )}
                  <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Enviando…' : 'Unirme a la reforma'}</Button>
                  <p className="text-center text-xs text-gable-700">Sin contraseñas. Te llega un enlace por email y listo.</p>
                </form>
              )}
              {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
