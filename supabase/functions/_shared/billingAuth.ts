// Comprueba que quien llama es administrador de la empresa y devuelve la fila de la organización.
import { createClient } from 'npm:@supabase/supabase-js@2'

export const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

export async function orgForAdmin(req: Request, orgId: string) {
  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: billing, error } = await user.rpc('org_billing', { p_org: orgId })
  if (error || !billing?.is_admin) return null
  const { data: org } = await admin.from('organizations').select('*').eq('id', orgId).single()
  const { data: { user: me } } = await user.auth.getUser()
  return org ? { org, email: me?.email ?? undefined } : null
}
