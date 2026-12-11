// Portal de Stripe: cambiar de plan o tarjeta, descargar facturas y cancelar. Body: { org_id }.
import { APP_URL, cors, json, stripe } from '../_shared/stripe.ts'
import { orgForAdmin } from '../_shared/billingAuth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { org_id } = await req.json() as { org_id: string }
    const ctx = await orgForAdmin(req, org_id)
    if (!ctx) return json({ error: 'Solo el administrador de la empresa puede ver la facturación' }, 403)
    if (!ctx.org.stripe_customer_id) return json({ error: 'Todavía no hay ningún pago con esta empresa' }, 400)
    const portal = await stripe<{ url: string }>('POST', 'billing_portal/sessions', { customer: ctx.org.stripe_customer_id, return_url: `${APP_URL}/app/plan` })
    return json({ url: portal.url })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
