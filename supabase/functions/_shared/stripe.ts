// Stripe por REST (sin SDK): formularios x-www-form-urlencoded y firma del webhook con HMAC-SHA256.
const KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? ''
export const APP_URL = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '')

export const PLANS = ['autonomo', 'estudio', 'empresa'] as const
export type Plan = (typeof PLANS)[number]
export type Interval = 'month' | 'year'

/** Precio de Stripe de cada plan: STRIPE_PRICE_ESTUDIO_MONTH, STRIPE_PRICE_ESTUDIO_YEAR… */
export const priceFor = (plan: Plan, interval: Interval) => Deno.env.get(`STRIPE_PRICE_${plan.toUpperCase()}_${interval.toUpperCase()}`) ?? ''
export function planForPrice(priceId: string): Plan | null {
  for (const p of PLANS) for (const i of ['month', 'year'] as const) if (priceFor(p, i) === priceId) return p
  return null
}

function form(data: Record<string, unknown>, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue
    const key = prefix ? `${prefix}[${k}]` : k
    if (typeof v === 'object') form(v as Record<string, unknown>, key, out)
    else out.append(key, String(v))
  }
  return out
}

export async function stripe<T = Record<string, unknown>>(method: 'GET' | 'POST', path: string, data?: Record<string, unknown>): Promise<T> {
  if (!KEY) throw new Error('Falta STRIPE_SECRET_KEY')
  const body = data ? form(data) : undefined
  const res = await fetch(`https://api.stripe.com/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? body : undefined,
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json?.error?.message ?? `Stripe ${res.status}`)
  return json as T
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Comprueba la cabecera Stripe-Signature (t=…,v1=…) con STRIPE_WEBHOOK_SECRET; tolera 5 minutos. */
export async function verifyStripeSignature(raw: string, header: string | null): Promise<boolean> {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  if (!secret || !header) return false
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]))
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3))
  const t = Number(parts.t)
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${raw}`)))
  return sigs.some((s) => s.length === expected.length && [...s].every((c, i) => c === expected[i]))
}

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
