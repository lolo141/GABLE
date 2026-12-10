import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMediaUrl } from '../components/MediaImage'
import { Avatar } from '../components/ui'
import { uploadMedia } from '../lib/media'
import type { Person } from '../lib/profiles'
import { supabase } from '../lib/supabase'
import type { WeeklyStory, WeeklyUpdate } from '../lib/types'

/** Lunes de la semana (offset 0 = esta semana) en formato AAAA-MM-DD. */
export function mondayISO(offset = 0) {
  const d = new Date(); d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7)
  return d.toLocaleDateString('sv-SE')
}
/** Domingo o lunes: toca escribir el resumen de la semana. */
export const isSummaryDay = () => [0, 1].includes(new Date().getDay())
const dayShort = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric' })

export function useWeekly(projectId: string, weekStart: string) {
  const [update, setUpdate] = useState<WeeklyUpdate | null | undefined>(undefined)
  const [stories, setStories] = useState<WeeklyStory[]>([])
  const reload = useCallback(async () => {
    const [u, s] = await Promise.all([
      supabase.from('weekly_updates').select('*').eq('project_id', projectId).eq('week_start', weekStart).maybeSingle(),
      supabase.from('weekly_stories').select('*').eq('project_id', projectId).eq('week_start', weekStart).is('deleted_at', null).order('created_at'),
    ])
    setUpdate((u.data as WeeklyUpdate | null) ?? null)
    setStories((s.data as WeeklyStory[]) ?? [])
  }, [projectId, weekStart])
  useEffect(() => { void reload() }, [reload])
  return { update, stories, reload }
}

// ------------------------------------------------------------ Historias (fila de círculos)
type Slide = { key: string; kind: 'resumen'; text: string; author: string | null; at: string } | { key: string; kind: 'story'; story: WeeklyStory }

function slidesOf(update: WeeklyUpdate | null | undefined, stories: WeeklyStory[]): Slide[] {
  const s: Slide[] = []
  if (update?.published_at || (update && update.summary)) s.push({ key: 'resumen', kind: 'resumen', text: update.summary, author: update.created_by, at: update.published_at ?? update.updated_at })
  for (const st of stories) s.push({ key: st.id, kind: 'story', story: st })
  return s
}

function StoryThumb({ path, caption }: { path: string | null; caption: string | null }) {
  const url = useMediaUrl(path)
  if (path && url) return <img src={url} alt="" className="h-full w-full rounded-full object-cover" />
  if (path) return <span className="h-full w-full animate-pulse rounded-full bg-sand-200" />
  return <span className="flex h-full w-full items-center justify-center rounded-full bg-amber-100 p-1 text-center text-[9px] font-semibold leading-tight text-amber-900">{(caption ?? '').slice(0, 18)}</span>
}

/** Fila de historias como en Instagram. El primer círculo es el resumen de la semana. */
export function StoryRow({ update, stories, people, seenKey }: { update: WeeklyUpdate | null | undefined; stories: WeeklyStory[]; people: Record<string, Person>; seenKey: string }) {
  const slides = slidesOf(update, stories)
  const [open, setOpen] = useState<number | null>(null)
  const [seen, setSeen] = useState<Set<string>>(() => new Set(JSON.parse(localStorage.getItem(seenKey) ?? '[]') as string[]))
  const markSeen = (k: string) => setSeen((prev) => {
    if (prev.has(k)) return prev
    const next = new Set(prev).add(k); localStorage.setItem(seenKey, JSON.stringify([...next])); return next
  })
  if (slides.length === 0) return null
  return (
    <>
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1" role="group" aria-label="Historias de la semana">
        {slides.map((s, i) => {
          const isSeen = seen.has(s.key)
          const label = s.kind === 'resumen' ? 'Resumen' : dayShort.format(new Date(s.story.created_at))
          return (
            <button key={s.key} onClick={() => setOpen(i)} className="flex w-16 shrink-0 flex-col items-center gap-1" aria-label={`Ver historia: ${label}`}>
              <span className={`rounded-full p-[3px] ${isSeen ? 'bg-sand-200' : 'bg-gradient-to-tr from-amber-400 via-clay-500 to-rose-500'}`}>
                <span className="block h-14 w-14 rounded-full bg-white p-[2px]">
                  {s.kind === 'resumen'
                    ? <span className="flex h-full w-full items-center justify-center rounded-full bg-gable-800 text-xl text-white">📝</span>
                    : <StoryThumb path={s.story.photo_path} caption={s.story.caption} />}
                </span>
              </span>
              <span className={`w-full truncate text-center text-[11px] ${isSeen ? 'text-gable-700' : 'font-semibold text-gable-900'}`}>{label}</span>
            </button>
          )
        })}
      </div>
      {open !== null && <StoryViewer slides={slides} start={open} people={people} onSeen={markSeen} onClose={() => setOpen(null)} />}
    </>
  )
}

const DURATION = 6000

function StoryViewer({ slides, start, people, onSeen, onClose }: { slides: Slide[]; start: number; people: Record<string, Person>; onSeen: (k: string) => void; onClose: () => void }) {
  const [i, setI] = useState(start)
  const [paused, setPaused] = useState(false)
  const s = slides[i]
  const timer = useRef<number | null>(null)
  const next = useCallback(() => setI((n) => { if (n + 1 >= slides.length) { onClose(); return n } return n + 1 }), [slides.length, onClose])
  const prev = () => setI((n) => Math.max(0, n - 1))
  useEffect(() => { onSeen(s.key) }, [s.key, onSeen])
  useEffect(() => {
    if (paused) return
    timer.current = window.setTimeout(next, DURATION)
    return () => { if (timer.current) window.clearTimeout(timer.current) }
  }, [i, paused, next])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev() }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', k)
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prevOverflow }
  }, [next, onClose])
  const authorId = s.kind === 'resumen' ? s.author : s.story.created_by
  const author = authorId ? people[authorId] : null
  const at = s.kind === 'resumen' ? s.at : s.story.created_at

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Historias de la semana" className="fixed inset-0 z-[65] flex items-center justify-center bg-black/90">
      <div className="relative flex h-full max-h-[52rem] w-full max-w-md flex-col overflow-hidden bg-black sm:h-[92dvh] sm:rounded-3xl"
        onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <div className="absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/60 to-transparent px-3 pb-6 pt-3">
          <div className="flex gap-1">
            {slides.map((x, k) => (
              <span key={x.key} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                {k < i && <span className="block h-full bg-white" />}
                {k === i && <span key={`${i}`} className="story-fill block h-full bg-white" style={{ animationDuration: `${DURATION}ms`, animationPlayState: paused ? 'paused' : 'running' }} />}
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-white">
            <Avatar name={author?.name ?? 'Equipo'} size={32} />
            <p className="min-w-0 flex-1 text-sm"><strong>{author?.name.split(' ')[0] ?? 'El equipo'}</strong> <span className="text-white/70">· {s.kind === 'resumen' ? 'Resumen de la semana' : dayShort.format(new Date(at))}</span></p>
            <button onClick={onClose} onPointerDown={(e) => e.stopPropagation()} aria-label="Cerrar" className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-white hover:bg-white/10">×</button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center">
          {s.kind === 'resumen'
            ? <div className="flex h-full w-full items-center bg-gradient-to-br from-gable-800 via-gable-700 to-emerald-700 px-7 py-24 text-white">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/70">Esta semana en obra</p>
                  <p className="mt-3 whitespace-pre-line font-display text-2xl leading-snug">{s.text}</p>
                </div>
              </div>
            : <StorySlide story={s.story} />}
        </div>

        <button className="absolute inset-y-0 left-0 z-[5] w-1/3" aria-label="Historia anterior" onClick={prev} />
        <button className="absolute inset-y-0 right-0 z-[5] w-2/3" aria-label="Siguiente historia" onClick={next} />
      </div>
    </div>,
    document.body,
  )
}

function StorySlide({ story }: { story: WeeklyStory }) {
  const url = useMediaUrl(story.photo_path)
  if (!story.photo_path) return (
    <div className="flex h-full w-full items-center bg-gradient-to-br from-amber-500 via-clay-500 to-rose-500 px-7 text-white">
      <p className="whitespace-pre-line font-display text-2xl leading-snug">{story.caption}</p>
    </div>
  )
  return (
    <div className="relative h-full w-full">
      {url ? <img src={url} alt={story.caption ?? ''} className="h-full w-full object-contain" /> : <div className="h-full w-full animate-pulse bg-white/10" />}
      {story.caption && (
        <p className="absolute inset-x-4 bottom-8 rounded-2xl bg-black/55 px-4 py-3 text-center text-[15px] leading-snug text-white backdrop-blur">{story.caption}</p>
      )}
    </div>
  )
}

// ------------------------------------------------------------ Editor del jefe de obra
export function WeeklyEditor({ projectId, people }: { projectId: string; people: Record<string, Person> }) {
  const week = mondayISO(0)
  const { update, stories, reload } = useWeekly(projectId, week)
  const [text, setText] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const draft = text ?? update?.summary ?? ''
  const published = !!update?.published_at
  const say = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2500) }

  async function save(publish: boolean) {
    if (!draft.trim()) return
    setBusy(true)
    const row = { summary: draft.trim(), ...(publish && !published ? { published_at: new Date().toISOString() } : {}) }
    const { error } = update
      ? await supabase.from('weekly_updates').update(row).eq('id', update.id)
      : await supabase.from('weekly_updates').insert({ project_id: projectId, week_start: week, ...row })
    setBusy(false)
    if (error) return say('No se ha podido guardar.')
    setText(null); await reload()
    say(publish && !published ? 'Resumen publicado ✓ · avisado en el chat' : 'Guardado ✓')
  }
  async function addStory(f: File | null) {
    if (!f && !caption.trim()) return
    setBusy(true)
    try {
      const photo_path = f ? (await uploadMedia(projectId, 'weekly', f)).path : null
      const { error } = await supabase.from('weekly_stories').insert({ project_id: projectId, week_start: week, photo_path, caption: caption.trim() || null })
      if (error) throw new Error(error.message)
      setCaption(''); await reload(); say('Historia publicada ✓')
    } catch { say('No se ha podido subir la historia.') }
    setBusy(false)
  }
  async function removeStory(id: string) {
    await supabase.from('weekly_stories').update({ deleted_at: new Date().toISOString() }).eq('id', id)
    await reload()
  }
  const due = !published && isSummaryDay()

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-sand-200" aria-label="Resumen de la semana">
      <div className="h-1.5 bg-amber-400" aria-hidden />
      <div className="flex items-center gap-2 border-b border-sand-100 bg-amber-50/80 px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100" aria-hidden>📝</span>
        <h3 className="flex-1 font-semibold">Resumen de la semana</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${published ? 'bg-emerald-100 text-emerald-800' : due ? 'bg-clay-500 text-white' : 'bg-sand-100 text-gable-700'}`}>
          {published ? 'Publicado' : due ? 'Toca hoy' : update ? 'Borrador' : 'Sin escribir'}
        </span>
      </div>
      <div className="space-y-4 p-4">
        <div>
          <label htmlFor="weekly-summary" className="text-sm text-gable-700">Qué va a pasar esta semana en la obra. Escríbelo el domingo o el lunes: el propietario lo ve en su inicio.</label>
          <textarea id="weekly-summary" rows={4} value={draft} onChange={(e) => setText(e.target.value)}
            placeholder="Ej.: Esta semana terminamos la fontanería y empezamos a alicatar el baño. El martes viene el electricista. El jueves necesitamos que elijas el rodapié."
            className="mt-2 w-full rounded-xl border-0 bg-sand-50 p-3 ring-1 ring-sand-200 focus:ring-2 focus:ring-gable-700" />
          <div className="mt-2 flex flex-wrap gap-2">
            {!published && <button disabled={busy || !draft.trim()} onClick={() => void save(true)} className="min-h-11 rounded-xl bg-gable-800 px-4 font-semibold text-white disabled:opacity-40">Publicar resumen</button>}
            {(!published || text !== null) && <button disabled={busy || !draft.trim()} onClick={() => void save(false)} className="min-h-11 rounded-xl px-4 font-medium ring-1 ring-sand-200 disabled:opacity-40">{published ? 'Guardar cambios' : 'Guardar borrador'}</button>}
          </div>
        </div>

        <div className="border-t border-sand-200 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-gable-700">📸 Historias de la semana</p>
          <p className="mt-1 text-sm text-gable-700">Sube fotos con un texto corto cuando quieras. El propietario las ve como historias.</p>
          <div className="mt-3 flex gap-2">
            <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Texto (opcional)" aria-label="Texto de la historia"
              className="min-h-11 min-w-0 flex-1 rounded-xl border-0 bg-sand-50 px-3 ring-1 ring-sand-200 focus:ring-2 focus:ring-gable-700" />
            <button disabled={busy} onClick={() => file.current?.click()} className="min-h-11 shrink-0 rounded-xl bg-clay-600 px-4 font-semibold text-white disabled:opacity-40">📷 Foto</button>
            {caption.trim() && <button disabled={busy} onClick={() => void addStory(null)} className="min-h-11 shrink-0 rounded-xl px-3 font-medium ring-1 ring-sand-200">Solo texto</button>}
            <input ref={file} type="file" accept="image/*" className="hidden" data-testid="story-file" onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) void addStory(f) }} />
          </div>
          {stories.length > 0 && (
            <div className="mt-3">
              <StoryRow update={update} stories={stories} people={people} seenKey={`gable-stories-staff-${projectId}`} />
              <ul className="mt-2 space-y-1 text-sm">
                {stories.map((s) => (
                  <li key={s.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-gable-800">{dayShort.format(new Date(s.created_at))} · {s.caption ?? 'Foto'}</span>
                    <button className="text-xs text-gable-700 underline" onClick={() => void removeStory(s.id)}>Quitar</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {msg && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}
      </div>
    </section>
  )
}
