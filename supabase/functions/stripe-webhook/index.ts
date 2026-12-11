// Webhook de Stripe: mantiene al día el plan y el estado de la suscripción de cada empresa.
// Desplegar con --no-verify-jwt. Eventos: checkout.session.completed y customer.subscription.*
import { planForPrice, verifyStripeSignature } from '../_shared/stripe.ts'
import { admin } from '../_shared/billingAuth.ts'

type Sub = {
  id: string; customer: string; status: string; cancel_at_period_end: boolean; current_period_end?: number
  metadata?: { org_id?: string }
  items: { data: { current_period_end?: number; price: { id: string; recurring?: { interval: 'month' | 'year' } } }[] }
}

async function orgId(customer: string, meta?: string) {
  if (meta) return meta
  const { data } = await admin.from('organizations').select('id').eq('stripe_customer_id', customer).maybeSingle()
  return data?.id as string | undefined
}

Deno.serve(async (req) => {
  const raw = await req.text()
  if (!(await verifyStripeSignature(raw, req.headers.get('Stripe-Signature')))) return new Response('firma no válida', { status: 400 })
  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, unknown> } }
  const obj = event.data.object

  if (event.type === 'checkout.session.completed' && obj.mode === 'subscription') {
    const org = await orgId(obj.customer as string, obj.client_reference_id as string)
    if (org) await admin.from('organizations').update({ stripe_customer_id: obj.customer, stripe_subscription_id: obj.subscription }).eq('id', org)
  }

  if (event.type.startsWith('customer.subscription.')) {
    const s = obj as unknown as Sub
    const org = await orgId(s.customer, s.metadata?.org_id)
    if (!org) return new Response('empresa no encontrada', { status: 200 })
    const item = s.items.data[0]
    const plan = item ? planForPrice(item.price.id) : null
    const end = s.current_period_end ?? item?.current_period_end
    const deleted = event.type === 'customer.subscription.deleted'
    await admin.from('organizations').update({
      ...(plan ? { plan } : {}),
      subscription_status: deleted ? 'canceled' : (['active', 'trialing', 'past_due', 'canceled', 'incomplete', 'unpaid'].includes(s.status) ? s.status : 'incomplete'),
      billing_interval: item?.price.recurring?.interval ?? null,
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
      cancel_at_period_end: !!s.cancel_at_period_end,
      stripe_customer_id: s.customer,
      stripe_subscription_id: deleted ? null : s.id,
    }).eq('id', org)
  }
  return new Response('ok')
})
