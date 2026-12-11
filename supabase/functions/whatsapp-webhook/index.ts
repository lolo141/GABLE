// Webhook de WhatsApp Cloud API: Meta nos manda aquí lo que escribe el propietario.
// `wa_route_inbound` decide el módulo (tema citado, #T12, último aviso o chat general) y lo guarda.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { downloadMedia, validSignature } from '../_shared/whatsapp.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

type WaMessage = {
  id: string; from: string; type: string
  text?: { body: string }; image?: { id: string; caption?: string }; document?: { id: string; caption?: string; filename?: string }
  button?: { text: string }; interactive?: { button_reply?: { title: string } }
  context?: { id: string }
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  // Verificación al dar de alta el webhook en Meta.
  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === Deno.env.get('WHATSAPP_VERIFY_TOKEN')
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '') : new Response('forbidden', { status: 403 })
  }
  const raw = await req.text()
  if (!(await validSignature(raw, req.headers.get('X-Hub-Signature-256')))) return new Response('bad signature', { status: 401 })
  const payload = JSON.parse(raw)
  const results = []
  for (const entry of payload.entry ?? []) for (const change of entry.changes ?? []) {
    for (const m of (change.value?.messages ?? []) as WaMessage[]) {
      const body = m.text?.body ?? m.image?.caption ?? m.document?.caption ?? m.button?.text ?? m.interactive?.button_reply?.title ?? null
      const media = m.image?.id ?? m.document?.id ?? null
      const { data: routed, error } = await db.rpc('wa_route_inbound', {
        p_wa_message_id: m.id, p_from_phone: `+${m.from}`, p_body: body ?? (media ? '' : null), p_context_wa_id: m.context?.id ?? null, p_photo_path: null,
      })
      if (error) { results.push({ id: m.id, error: error.message }); continue }
      // Adjuntos: se descargan de Meta, se suben a Storage de la reforma y se enlazan al mensaje.
      if (media && routed?.id && routed?.project_id) {
        const file = await downloadMedia(media)
        if (file) {
          const ext = file.mime.includes('pdf') ? 'pdf' : file.mime.includes('png') ? 'png' : 'jpg'
          // Misma carpeta que las fotos subidas desde Gable, para que las vea quien ve el tema o el chat.
          const path = routed.issue_id ? `${routed.project_id}/issues/${routed.issue_id}/wa-${m.id}.${ext}` : `${routed.project_id}/chat/wa-${m.id}.${ext}`
          const up = await db.storage.from('project-media').upload(path, file.bytes, { contentType: file.mime, upsert: true })
          if (!up.error) await db.from(routed.table).update({ photo_path: path }).eq('id', routed.id)
        }
      }
      results.push({ id: m.id, ...routed })
    }
  }
  // Meta reintenta si no respondemos 200; los duplicados los descarta wa_route_inbound.
  return Response.json({ ok: true, results })
})
