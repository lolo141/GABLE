import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Spinner } from '../components/ui'

// Destino del magic link. supabase-js intercambia el código PKCE de la URL por la sesión.
export default function AuthCallback() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { session, loading, isProfessional } = useAuth()
  useEffect(() => {
    if (loading || !session) return
    const next = params.get('next')
    navigate(next && next.startsWith('/') ? next : isProfessional ? '/app' : '/portal', { replace: true })
  }, [loading, session, isProfessional, params, navigate])
  return <Spinner />
}
