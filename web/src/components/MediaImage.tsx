import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { mediaUrl } from '../lib/media'

export function useMediaUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    if (path) void mediaUrl(path).then((u) => { if (alive) setUrl(u) })
    return () => { alive = false }
  }, [path])
  return path ? url : null
}

export function MediaImage({ path, alt = '', className = '', onClick }: { path: string; alt?: string; className?: string; onClick?: (url: string) => void }) {
  const url = useMediaUrl(path)
  if (!url) return <div className={`animate-pulse bg-sand-200 ${className}`} />
  const img = <img src={url} alt={alt} loading="lazy" className={`object-cover ${className}`} />
  return onClick ? <button type="button" className="block w-full text-left" onClick={() => onClick(url)}>{img}</button> : img
}

export function Lightbox({ url, onClose }: { url: string | null; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  if (!url) return null
  // En el body, para que ningún bloque con animación o scroll lo recorte.
  return createPortal(
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4" onClick={onClose}>
      <img src={url} alt="" className="max-h-full max-w-full rounded-lg" />
      <button className="absolute right-4 top-4 rounded-full bg-white/15 px-3 py-1.5 text-sm text-white" onClick={onClose}>Cerrar</button>
    </div>,
    document.body,
  )
}
