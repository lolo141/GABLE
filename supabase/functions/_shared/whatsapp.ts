// Capa de mensajería de Gable sobre WhatsApp Cloud API (Meta).
// Sin WHATSAPP_TOKEN funciona en modo sandbox: no envía nada, solo devuelve un id simulado,
// para poder probar el flujo completo sin cuenta de Meta.

const API = `https://graph.facebook.com/${Deno.env.get('WHATSAPP_API_VERSION') ?? 'v23.0'}`
const TOKEN = Deno.env.get('WHATSAPP_TOKEN') ?? ''
const PHONE_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') ?? ''
export const SANDBOX = !TOKEN || !PHONE_ID

export type SendResult = { id: string } | { error: string }

async function post(payload: Record<string, unknown>): Promise<SendResult> {
  if (SANDBOX) return { id: `sandbox.${crypto.randomUUID()}` }
  const res = await fetch(`${API}/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) return { error: json?.error?.message ?? `HTTP ${res.status}` }
  return { id: json?.messages?.[0]?.id ?? '' }
}

const digits = (e164: string) => e164.replace(/^\+/, '')

/** Texto libre: solo dentro de las 24 h desde el último mensaje del propietario. */
export function sendText(to: string, text: string) {
  return post({ to: digits(to), type: 'text', text: { body: text, preview_url: true } })
}

/** Foto con pie (dentro de las 24 h). `link` es una URL firmada de Storage. */
export function sendImage(to: string, link: string, caption: string) {
  return post({ to: digits(to), type: 'image', image: { link, caption } })
}

/**
 * Fuera de las 24 h Meta solo deja enviar plantillas aprobadas. La plantilla `gable_aviso`
 * (categoría «utility», idioma es) tiene dos variables: {{1}} = cabecera del tema, {{2}} = mensaje.
 */
export function sendTemplate(to: string, header: string, body: string) {
  return post({
    to: digits(to), type: 'template',
    template: {
      name: Deno.env.get('WHATSAPP_TEMPLATE') ?? 'gable_aviso',
      language: { code: Deno.env.get('WHATSAPP_TEMPLATE_LANG') ?? 'es' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: header.replace(/\*/g, '') }, { type: 'text', text: body.slice(0, 900) }] }],
    },
  })
}

/** Descarga un adjunto recibido (foto o PDF) a partir de su id de Meta. */
export async function downloadMedia(mediaId: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (SANDBOX) return null
  const meta = await fetch(`${API}/${mediaId}`, { headers: { Authorization: `Bearer ${TOKEN}` } }).then((r) => r.json())
  if (!meta?.url) return null
  const file = await fetch(meta.url, { headers: { Authorization: `Bearer ${TOKEN}` } })
  if (!file.ok) return null
  return { bytes: new Uint8Array(await file.arrayBuffer()), mime: meta.mime_type ?? 'application/octet-stream' }
}

/** Firma de Meta en cada webhook (X-Hub-Signature-256 = HMAC-SHA256 del cuerpo con el App Secret). */
export async function validSignature(raw: string, header: string | null): Promise<boolean> {
  const secret = Deno.env.get('WHATSAPP_APP_SECRET')
  if (!secret) return SANDBOX // en sandbox no hay firma
  if (!header?.startsWith('sha256=')) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)))
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('')
  const given = header.slice(7)
  if (given.length !== hex.length) return false
  let diff = 0
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ given.charCodeAt(i)
  return diff === 0
}
