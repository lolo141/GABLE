import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { useAuth } from './AuthProvider'

export function RequireSession({ children, loginPath = '/login' }: { children: ReactNode; loginPath?: string }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!session) return <Navigate to={loginPath} replace state={{ from: location.pathname }} />
  return <>{children}</>
}

/** La vista profesional solo para quien pertenece a una organización o tiene rol interno en una obra. */
export function RequireProfessional({ children }: { children: ReactNode }) {
  const { isProfessional, loading } = useAuth()
  if (loading) return <Spinner />
  if (!isProfessional) return <Navigate to="/portal" replace />
  return <>{children}</>
}

export function HomeRedirect() {
  const { session, loading, isProfessional } = useAuth()
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/login" replace />
  return <Navigate to={isProfessional ? '/app' : '/portal'} replace />
}
