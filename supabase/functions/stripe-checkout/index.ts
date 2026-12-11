// Abre el pago de Stripe para que la empresa elija plan. Si ya tiene suscripción, la manda al portal
// de Stripe (cambiar de plan, tarjeta, facturas). Body: { org_id, plan, interval }.
import { APP_URL, cors, json, PLANS, priceFor, stripe, type Interval, type Plan } from '../_shared/stripe.ts'
import { admin, orgForAdmin } from '../_shared/billingAuth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { org_id, plan, interval } = await req.json() as { org_id: string; plan: Plan; interval: Interval }
    if (!PLANS.includes(plan) || !['month', 'year'].includes(interval)) return json({ error: 'Plan no válido' }, 400)
    const ctx = await orgForAdmin(req, org_id)
    if (!ctx) return json({ error: 'Solo el administrador de la empresa puede cambiar el plan' }, 403)
    const { org } = ctx
    const back = `${APP_URL}/app/plan`

    if (org.stripe_subscription_id && ['active', 'trialing', 'past_due'].includes(org.subscription_status)) {
      const portal = await stripe<{ url: string }>('POST', 'billing_portal/sessions', { customer: org.stripe_customer_id, return_url: back })
      return json({ url: portal.url })
    }
    const price = priceFor(plan, interval)
    if (!price) return json({ error: `Falta el precio de Stripe para ${plan} (${interval})` }, 500)

    let customer = org.stripe_customer_id as string | null
    if (!customer) {
      const c = await stripe<{ id: string }>('POST', 'customers', {
        name: org.name, email: ctx.email, preferred_locales: { 0: 'es' }, metadata: { org_id },
      })
      customer = c.id
      await admin.from('organizations').update({ stripe_customer_id: customer }).eq('id', org_id)
    }
    // Lo que quede de la prueba gratis se respeta (Stripe exige al menos 48 h).
    const trialEnd = Math.floor(new Date(org.trial_ends_at).getTime() / 1000)
    const keepTrial = org.plan === 'prueba' && trialEnd - Date.now() / 1000 > 49 * 3600
    const session = await stripe<{ url: string }>('POST', 'checkout/sessions', {
      mode: 'subscription', customer, client_reference_id: org_id, locale: 'es',
      line_items: { 0: { price, quantity: 1 } },
      subscription_data: { metadata: { org_id }, ...(keepTrial ? { trial_end: trialEnd } : {}) },
      allow_promotion_codes: true, billing_address_collection: 'required',
      tax_id_collection: { enabled: true }, customer_update: { name: 'auto', address: 'auto' },
      success_url: `${back}?ok=1`, cancel_url: back,
    })
    return json({ url: session.url })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
