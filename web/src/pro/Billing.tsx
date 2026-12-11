import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Badge, Button, Card } from '../components/ui'
import { formatDate } from '../lib/format'
import { PLAN_FEATURES, PLANS, planName, trialDaysLeft, type Billing, type PlanCode } from '../lib/plans'
import { supabase } from '../lib/supabase'
import { useBilling } from '../lib/useBilling'

function Status({ b }: { b: Billing }) {
  if (b.plan === 'prueba') {
    const left = trialDaysLeft(b)
    return left > 0
      ? <p>Estás en la <b>prueba gratis</b>: te quedan <b>{left} {left === 1 ? 'día' : 'días'}</b> (hasta el {formatDate(b.trial_ends_at)}). Elige un plan cuando quieras; lo que quede de prueba no se cobra.</p>
      : <p>La prueba gratis terminó el {formatDate(b.trial_ends_at)}. Tus reformas siguen ahí, pero para crear nuevas elige un plan.</p>
  }
  const renew = b.current_period_end ? formatDate(b.current_period_end) : null
  if (b.status === 'past_due' || b.status === 'unpaid') return <p>No se ha podido cobrar el plan <b>{planName(b.plan)}</b>. Revisa la tarjeta en «Gestionar pago y facturas».</p>
  if (b.status === 'canceled') return <p>La suscripción al plan <b>{planName(b.plan)}</b> está cancelada. Tus reformas siguen ahí; elige un plan para crear nuevas.</p>
  return <p>Plan <b>{planName(b.plan)}</b> · {b.interval === 'year' ? 'anual' : 'mensual'}{renew && (b.cancel_at_period_end ? ` · se cancela el ${renew}` : ` · se renueva el ${renew}`)}.</p>
}

export default function BillingPage() {
  const { orgs } = useAuth()
  const org = orgs[0]
  const { billing, reload } = useBilling(org?.org_id)
  const [demoOk, setDemoOk] = useState(false)
  const [params] = useSearchParams()
  const [interval, setInterval] = useState<'month' | 'year'>('month')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function go(fn: 'stripe-checkout' | 'stripe-portal', plan?: PlanCode) {
    if (!org) return
    setBusy(plan ?? fn); setError(null)
    const { data, error } = await supabase.functions.invoke(fn, { body: { org_id: org.org_id, plan, interval } })
    const res = data as { url?: string; error?: string; demo?: boolean } | null
    if (res?.demo) { setBusy(null); if (res.error) setError(res.error); else { await reload(); setDemoOk(true) } return }
    const url = res?.url
    if (error || !url) { setError((data as { error?: string } | null)?.error ?? 'No se ha podido abrir el pago. Inténtalo de nuevo en un momento.'); setBusy(null); return }
    window.location.href = url
  }

  if (!org) return <Alert>Primero crea tu empresa en <Link className="underline" to="/app/organizacion">Organización</Link>.</Alert>
  const subscribed = billing && billing.plan !== 'prueba' && ['active', 'trialing', 'past_due'].includes(billing.status)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Plan y facturación</h1>
        <p className="mt-1 text-gable-700">Los propietarios nunca pagan. Pagas por las reformas que tienes en marcha a la vez.</p>
      </div>
      {(params.get('ok') || demoOk) && <Alert tone="success">¡Gracias! Tu suscripción está activa. Stripe te enviará la factura por email.</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      {billing && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 text-gable-800"><Status b={billing} />
            <p className="mt-1 text-sm text-gable-700">Reformas activas: <b>{billing.active_projects}</b>{billing.limit != null ? ` de ${billing.limit}` : ' (sin límite)'}. Las finalizadas y archivadas no cuentan.</p>
          </div>
          {billing.is_admin && billing.has_customer && <Button variant="secondary" disabled={!!busy} onClick={() => void go('stripe-portal')}>{busy === 'stripe-portal' ? 'Abriendo…' : 'Gestionar pago y facturas'}</Button>}
        </Card>
      )}
      {billing && !billing.is_admin && <Alert>Solo el administrador de la empresa puede cambiar el plan.</Alert>}

      <div className="flex items-center gap-1 self-start rounded-lg bg-white p-1 ring-1 ring-sand-200 w-fit" role="tablist">
        {(['month', 'year'] as const).map((i) => (
          <button key={i} role="tab" aria-selected={interval === i} onClick={() => setInterval(i)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${interval === i ? 'bg-gable-800 text-white' : 'text-gable-700'}`}>
            {i === 'month' ? 'Mensual' : 'Anual · 2 meses gratis'}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const current = billing?.plan === p.code && subscribed
          return (
            <Card key={p.code} className={`flex flex-col ${p.code === 'estudio' ? 'ring-2 ring-gable-700' : ''}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{p.name}</h2>
                {current ? <Badge tone="green">Tu plan</Badge> : p.code === 'estudio' && <Badge>El más elegido</Badge>}
              </div>
              <p className="mt-1 text-sm text-gable-700">{p.para}</p>
              <p className="mt-4"><span className="text-4xl font-semibold text-gable-900">{interval === 'month' ? p.month : p.year} €</span><span className="text-gable-700"> /{interval === 'month' ? 'mes' : 'año'} + IVA</span></p>
              {interval === 'year' && <p className="text-xs text-gable-700">equivale a {Math.round(p.year / 12)} € al mes</p>}
              <p className="mt-3 font-medium text-gable-900">{p.reformas ? `Hasta ${p.reformas} reformas activas` : 'Reformas activas ilimitadas'}</p>
              <ul className="mt-3 flex-1 space-y-1.5 text-sm text-gable-800">
                {PLAN_FEATURES.map((f) => <li key={f} className="flex gap-2"><span className="text-emerald-600" aria-hidden>✓</span>{f}</li>)}
              </ul>
              {billing?.is_admin && (
                <Button className="mt-5" variant={current ? 'secondary' : 'primary'} disabled={!!busy || !!current} onClick={() => void go('stripe-checkout', p.code)}>
                  {busy === p.code ? 'Abriendo pago…' : current ? 'Plan actual' : subscribed ? `Cambiar a ${p.name}` : `Elegir ${p.name}`}
                </Button>
              )}
            </Card>
          )
        })}
      </div>
      <p className="text-sm text-gable-700">Pago seguro con Stripe. Factura con tu CIF cada mes o cada año. Cancela cuando quieras y conservas el acceso hasta el final del periodo pagado.</p>
    </div>
  )
}
