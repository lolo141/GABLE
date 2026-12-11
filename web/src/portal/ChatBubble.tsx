import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { ChatPanel } from '../comms/ChatPanel'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'

/** Burbuja flotante de chat: siempre a mano en el portal, con el número de mensajes sin leer. */
export function ChatBubble({ projectId, staff = false, threadPath }: { projectId: string; staff?: boolean; threadPath?: (issueId: string) => string }) {
  const me = useAuth().session?.user.id
  const key = `gable:chat-seen:${projectId}:${me}`
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const count = useCallback(async () => {
    const seen = localStorage.getItem(key) ?? '1970-01-01'
    const { data } = await supabase.from('chat_messages').select('author_id, created_at').eq('project_id', projectId).is('deleted_at', null).order('created_at')
    setUnread(((data as { author_id: string | null; created_at: string }[]) ?? []).filter((m) => m.author_id !== me && m.created_at > seen).length)
  }, [projectId, me, key])
  useEffect(() => { void count() }, [count])
  useProjectChanges('chat_messages', projectId, () => void count())
  const toggle = () => {
    if (!open) { localStorage.setItem(key, new Date().toISOString()); setUnread(0) }
    setOpen(!open)
  }
  return (
    <>
      {open && (
        <div className="animate-pop fixed inset-x-2 bottom-36 top-16 z-40 sm:inset-x-auto sm:bottom-24 sm:right-6 sm:top-auto sm:h-[min(640px,75dvh)] sm:w-[400px]" style={{ transformOrigin: 'bottom right' }}>
          <ChatPanel projectId={projectId} staff={staff} threadPath={threadPath ?? ((i) => `/portal/${projectId}/temas/${i}`)} className="h-full shadow-2xl" />
        </div>
      )}
      <button onClick={toggle} aria-label={open ? 'Cerrar chat' : `Abrir chat${unread ? `, ${unread} sin leer` : ''}`}
        className={`fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gable-800 text-white shadow-xl transition hover:scale-105 active:scale-95 sm:bottom-6 sm:right-6 ${unread && !open ? 'animate-float' : ''}`}>
        {unread > 0 && !open && <span className="animate-ping-soft absolute inset-0 rounded-full bg-gable-700" />}
        {open
          ? <span className="relative text-2xl leading-none">×</span>
          : <svg viewBox="0 0 24 24" className="relative h-7 w-7" fill="currentColor"><path d="M12 3C6.5 3 2 6.9 2 11.6c0 2.6 1.4 4.9 3.6 6.5L5 21.5l3.9-2A11 11 0 0 0 12 20.2c5.5 0 10-3.9 10-8.6S17.5 3 12 3z" /></svg>}
        {unread > 0 && !open && <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-clay-500 px-1.5 text-xs font-bold ring-2 ring-sand-50">{unread}</span>}
      </button>
    </>
  )
}
