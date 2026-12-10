import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { HomeRedirect, RequireProfessional, RequireSession } from './auth/guards'
import { Alert } from './components/ui'
import { supabaseConfigured } from './lib/supabase'
import AuthCallback from './pages/AuthCallback'
import ClientAccess from './pages/ClientAccess'
import Login from './pages/Login'
import Register from './pages/Register'
import PortalHome from './portal/PortalHome'
import PortalLayout from './portal/PortalLayout'
import PortalProject from './portal/PortalProject'
import Dashboard from './pro/Dashboard'
import NewProject from './pro/NewProject'
import Organization from './pro/Organization'
import ProfilePage from './pro/ProfilePage'
import ProjectLayout from './pro/ProjectLayout'
import ProjectSummary from './pro/ProjectSummary'
import ProjectTeam from './pro/ProjectTeam'
import ProLayout from './pro/ProLayout'

export default function App() {
  if (!supabaseConfigured) {
    return <div className="mx-auto max-w-lg p-10"><Alert tone="error">Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver web/.env.example).</Alert></div>
  }
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route path="/registro" element={<Register />} />
          <Route path="/acceso" element={<ClientAccess />} />
          <Route path="/auth/callback" element={<AuthCallback />} />

          {/* Vista profesional */}
          <Route path="/app" element={<RequireSession><RequireProfessional><ProLayout /></RequireProfessional></RequireSession>}>
            <Route index element={<Dashboard />} />
            <Route path="obras/nueva" element={<NewProject />} />
            <Route path="obras/:id" element={<ProjectLayout />}>
              <Route index element={<ProjectSummary />} />
              <Route path="equipo" element={<ProjectTeam />} />
            </Route>
            <Route path="organizacion" element={<Organization />} />
            <Route path="perfil" element={<ProfilePage />} />
          </Route>

          {/* Vista cliente */}
          <Route path="/portal" element={<RequireSession loginPath="/acceso"><PortalLayout /></RequireSession>}>
            <Route index element={<PortalHome />} />
            <Route path=":id" element={<PortalProject />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
