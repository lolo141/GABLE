import { Fragment } from 'react'
import { URL_RE } from './data'

/** Texto con los enlaces clicables (se abren en otra pestaña). */
export function Linkified({ text, className = '' }: { text: string; className?: string }) {
  const parts: (string | { url: string })[] = []
  let last = 0
  for (const m of text.matchAll(URL_RE)) {
    if (m.index! > last) parts.push(text.slice(last, m.index))
    parts.push({ url: m[0] })
    last = m.index! + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {parts.map((p, i) => typeof p === 'string' ? <Fragment key={i}>{p}</Fragment> : (
        <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="font-medium underline decoration-1 underline-offset-2">
          {p.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}{p.url.length > 56 ? '…' : ''}
        </a>
      ))}
    </span>
  )
}
