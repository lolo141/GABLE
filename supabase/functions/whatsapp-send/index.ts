// Envía al propietario los avisos pendientes de `wa_outbox`.
// Se llama desde un Database Webhook de Supabase (INSERT en wa_outbox) o cada minuto con pg_cron.
// Mensaje: cabecera en negrita (de qué se habla) + texto + enlace al tema en Gable.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { SANDBOX, sendImage, sendTemplate, sendText } from '../_shared/whatsapp.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const APP_URL = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '')

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? ''
  if (auth !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` && auth !== `Bearer ${Deno.env.get('WHATSAPP_SEND_SECRET') ?? '-'}`) {
    return new Response('forbidden', { status: 403 })
  }
  const { data: rows } = await db.from('wa_outbox').select('*').eq('status', 'pendiente').order('created_at').limit(50)
  let sent = 0
  for (const o of rows ?? []) {
    const link = APP_URL ? `${APP_URL}/portal/${o.project_id}${o.issue_id ? `/temas/${o.issue_id}` : '/chat'}` : ''
    const text = `${o.header}\n${o.body}${link ? `\n\nVer en Gable: ${link}` : ''}\n\n_Responde citando este mensaje para seguir en este tema._`
    // ¿Estamos dentro de las 24 h desde su último mensaje? Si no, solo vale la plantilla.
    const { data: last } = await db.from('wa_inbound').select('created_at').eq('user_id', o.to_user_id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    const open = SANDBOX || (last && Date.now() - new Date(last.created_at).getTime() < 23.5 * 3600_000)
    let res
    if (!open) res = await sendTemplate(o.to_phone, o.header, o.body)
    else if (o.photo_path) {
      const { data: signed } = await db.storage.from('project-media').createSignedUrl(o.photo_path, 3600)
      res = signed?.signedUrl ? await sendImage(o.to_phone, signed.signedUrl, text) : await sendText(o.to_phone, text)
    } else res = await sendText(o.to_phone, text)
    if ('id' in res) {
      await db.from('wa_outbox').update({ status: 'enviado', wa_message_id: res.id, sent_at: new Date().toISOString(), error: null }).eq('id', o.id)
      sent++
    } else {
      await db.from('wa_outbox').update({ status: 'error', error: res.error }).eq('id', o.id)
    }
  }
  return Response.json({ sent, pending: (rows?.length ?? 0) - sent, sandbox: SANDBOX })
})
