import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { getOrCreateJoinLink, joinUrl, regenerateJoinLink, shareText, type JoinLink, type JoinRole } from '../lib/joinLink'
const IS_DEMO = import.meta.env.VITE_DEMO === '1'

/** Enlace de la reforma, como en Tricount: se comparte por WhatsApp o email y quien lo abre se une. */
export function ShareLinkCard({ projectId, projectName, compact = false }: { projectId: string; projectName: string; compact?: boolean }) {
  const me = useAuth().session?.user.id
  const navigate = useNavigate()
  const [role, setRole] = useState<JoinRole>('cliente')
  const [link, setLink] = useState<JoinLink | null | undefined>(undefined)
  const [copied, setCopied] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)

  useEffect(() => {
    if (!me) return
    let alive = true
    setLink(undefined)
    void getOrCreateJoinLink(projectId, role, me).then((l) => { if (alive) setLink(l) })
    return () => { alive = false }
  }, [projectId, role, me])

  const url = link ? joinUrl(link.code) : ''
  const text = link ? shareText(projectName, url, role) : ''
  async function copy() {
    try { await navigator.clipboard.writeText(url) } catch { /* sin permiso: el enlace sigue visible */ }
    setCopied(true); setTimeout(() => setCopied(false), 1800)
  }
  async function nativeShare() {
    try { await navigator.share({ title: projectName, text }) } catch { /* cancelado */ }
  }
  async function regenerate() {
    if (!link || !me) return
    setConfirmNew(false); setLink(undefined)
    setLink(await regenerateJoinLink(link, me))
  }

  const tab = (r: JoinRole, label: string) => (
    <button key={r} onClick={() => setRole(r)} aria-pressed={role === r}
      className={`min-h-9 flex-1 rounded-full px-3 text-sm font-medium transition ${role === r ? 'bg-white text-gable-900 shadow-sm' : 'text-gable-700'}`}>{label}</button>
  )

  return (
    <div className={compact ? '' : 'rounded-3xl bg-white p-5 ring-1 ring-sand-200'}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gable-50 text-2xl" aria-hidden>🔗</span>
        <div>
          <h2 className="font-semibold">Enlace de la reforma</h2>
          <p className="text-sm text-gable-700">Compártelo por WhatsApp o email. Quien lo abra se une con su nombre y su email, sin contraseñas ni registro.</p>
        </div>
      </div>
      <div className="mt-4 flex gap-1 rounded-full bg-sand-100 p-1" role="group" aria-label="Para quién es el enlace">
        {tab('cliente', '🏡 Propietarios')}{tab('colaborador', '👷 Equipo')}
      </div>
      {link === undefined ? <p className="mt-4 h-24 animate-pulse rounded-2xl bg-sand-100" /> : link === null ? (
        <p className="mt-4 rounded-2xl bg-clay-100 p-3 text-sm text-clay-600">Solo la dirección facultativa y el jefe de reforma pueden crear el enlace.</p>
      ) : (
        <div className="animate-rise">
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-sand-50 p-2 pl-3 ring-1 ring-sand-200">
            <span className="min-w-0 flex-1 truncate font-mono text-sm text-gable-800" data-testid="join-url">{url}</span>
            <button onClick={() => void copy()} className="shrink-0 rounded-xl bg-white px-3 py-2 text-sm font-medium ring-1 ring-sand-200">{copied ? '¡Copiado!' : 'Copiar'}</button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-3 font-semibold text-white transition hover:brightness-95">
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.2-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.8 1 3.8.8a3.3 3.3 0 0 0 2.1-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.1-.3-.2-.6-.3zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z" /></svg>
              WhatsApp
            </a>
            <a href={`mailto:?subject=${encodeURIComponent(`Reforma «${projectName}» en Gable`)}&body=${encodeURIComponent(text)}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gable-800 px-3 font-semibold text-white transition hover:bg-gable-900">✉️ Email</a>
          </div>
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <button onClick={() => void nativeShare()} className="mt-2 min-h-11 w-full rounded-2xl text-sm font-medium text-gable-800 ring-1 ring-sand-200">Compartir de otra forma…</button>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            {IS_DEMO && <button className="font-medium text-gable-800 underline" onClick={() => navigate(`/unirse/${link.code}`)}>Probar el enlace →</button>}
            {confirmNew ? (
              <span className="flex items-center gap-2">
                <span className="text-gable-700">¿El actual dejará de funcionar?</span>
                <button className="font-medium text-clay-600 underline" onClick={() => void regenerate()}>Sí, crear otro</button>
                <button className="text-gable-700 underline" onClick={() => setConfirmNew(false)}>No</button>
              </span>
            ) : <button className="ml-auto text-gable-700 underline" onClick={() => setConfirmNew(true)}>Crear enlace nuevo</button>}
          </div>
        </div>
      )}
    </div>
  )
}
