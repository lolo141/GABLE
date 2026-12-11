import { lazy, Suspense } from 'react'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { HomeRedirect, RequireProfessional, RequireSession } from './auth/guards'
import { Alert } from './components/ui'
import { supabaseConfigured } from './lib/supabase'
import AuthCallback from './pages/AuthCallback'
import JoinProject from './pages/JoinProject'
import ClientAccess from './pages/ClientAccess'
import Login from './pages/Login'
import Welcome from './pages/Welcome'
import Register from './pages/Register'
import PortalHome from './portal/PortalHome'
import PortalLayout from './portal/PortalLayout'
import PortalProject from './portal/PortalProject'
import { PortalChat, PortalDocs, PortalPayments, PortalTopics } from './portal/PortalComms'
import Dashboard from './pro/Dashboard'
import NewProject from './pro/NewProject'
import Organization from './pro/Organization'
import BillingPage from './pro/Billing'
import ProfilePage from './pro/ProfilePage'
import { ProjectChat, ProjectDocs, ProjectThreads } from './pro/ProjectComms'
import ProjectLayout from './pro/ProjectLayout'
import ProjectPayments from './pro/ProjectPayments'
import BudgetPage from './pro/budget/BudgetPage'
import ProjectInvoices from './pro/ProjectInvoices'
import ImportBC3 from './pro/budget/ImportBC3'
import PlanWizard from './pro/PlanWizard'
import ProjectSummary from './pro/ProjectSummary'
import ProjectTeam from './pro/ProjectTeam'
import ProLayout from './pro/ProLayout'
import Customize from './pro/Customize'

const DEMO = import.meta.env.VITE_DEMO === '1'
// En la demo publicada como página no hay URL navegable: router en memoria y panel de demo.
const Router = DEMO ? MemoryRouter : BrowserRouter
const DemoBar = DEMO ? lazy(() => import('./demo/DemoBar')) : null
const DemoStart = DEMO ? lazy(() => import('./demo/DemoStart')) : null

export default function App() {
  if (!supabaseConfigured) {
    return <div className="mx-auto max-w-lg p-10"><Alert tone="error">Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver web/.env.example).</Alert></div>
  }
  return (
    <AuthProvider>
      <Router {...(DEMO ? { initialEntries: ['/bienvenida'] } : {})}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          {DemoStart && <Route path="/demo" element={<Suspense fallback={null}><DemoStart /></Suspense>} />}
          <Route path="/bienvenida" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/registro" element={<Register />} />
          <Route path="/acceso" element={<ClientAccess />} />
          <Route path="/unirse/:code" element={<JoinProject />} />
          <Route path="/auth/callback" element={<AuthCallback />} />

          {/* Vista profesional */}
          <Route path="/app" element={<RequireSession><RequireProfessional><ProLayout /></RequireProfessional></RequireSession>}>
            <Route index element={<Dashboard />} />
            <Route path="obras/nueva" element={<NewProject />} />
            <Route path="obras/:id" element={<ProjectLayout />}>
              <Route index element={<ProjectSummary />} />
              <Route path="equipo" element={<ProjectTeam />} />
              <Route path="chat" element={<ProjectChat />} />
              <Route path="hilos" element={<ProjectThreads />} />
              <Route path="hilos/:issueId" element={<ProjectThreads />} />
              <Route path="planos" element={<ProjectDocs />} />
              <Route path="pagos" element={<ProjectPayments />} />
              <Route path="facturas" element={<div className="space-y-10"><ProjectInvoices /><ProjectPayments /></div>} />
              <Route path="presupuesto" element={<BudgetPage />} />
              <Route path="presupuesto/importar" element={<ImportBC3 />} />
              <Route path="plan" element={<PlanWizard />} />
            </Route>
            <Route path="plan" element={<BillingPage />} />
            <Route path="organizacion" element={<Organization />} />
            <Route path="organizacion/personalizar" element={<Customize />} />
            <Route path="perfil" element={<ProfilePage />} />
          </Route>

          {/* Vista cliente */}
          <Route path="/portal" element={<RequireSession loginPath="/acceso"><PortalLayout /></RequireSession>}>
            <Route index element={<PortalHome />} />
            <Route path=":id" element={<PortalProject />} />
            <Route path=":id/chat" element={<PortalChat />} />
            <Route path=":id/temas" element={<PortalTopics />} />
            <Route path=":id/temas/:issueId" element={<PortalTopics />} />
            <Route path=":id/planos" element={<PortalDocs />} />
            <Route path=":id/pagos" element={<PortalPayments />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {DemoBar && <Suspense fallback={null}><DemoBar /></Suspense>}
      </Router>
    </AuthProvider>
  )
}
