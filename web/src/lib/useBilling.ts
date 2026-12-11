import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Billing } from './plans'

export function useBilling(orgId: string | undefined) {
  const [billing, setBilling] = useState<Billing | null>(null)
  const load = useCallback(async () => {
    if (!orgId) return
    const { data } = await supabase.rpc('org_billing', { p_org: orgId })
    if (data) setBilling(data as Billing)
  }, [orgId])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])
  return { billing, reload: load }
}
