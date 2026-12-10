import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox, MediaImage } from '../components/MediaImage'
import { Alert, Badge, Button, Field, Input, Select, Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { uploadMedia } from '../lib/media'
import { useProjectPeople } from '../lib/profiles'
import { useProjectChanges } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import type { Issue, IssueComment, IssueKind, IssuePriority, IssueStatus } from '../lib/types'
import { Composer } from './Composer'
import { formatTime, dayLabel, KIND_LABEL, PRIORITY_LABEL, relativeShort, ROLE_SHORT, statusLabel, statusTone, useIssues, useMilestones } from './data'
import { Linkified } from './Linkified'

type Filter = 'todos' | IssueKind

/** Lista de hilos: incidencias de obra y decisiones con el propietario (azulejos, colores…). */
export function ThreadList({ projectId, basePath, staff, clientOnly = false }: {
  projectId: string; basePath: string; staff: boolean; clientOnly?: boolean
}) {
  const { issues, reload } = useIssues(projectId, clientOnly)
  const [filter, setFilter] = useState<Filter>('todos')
  const [showClosed, setShowClosed] = useState(false)
  const [creating, setCreating] = useState<IssueKind | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const navigate = useNavigate()

  useEffect(() => {
    void supabase.from('issue_comments').select('issue_id').eq('project_id', projectId).then(({ data }) => {
      const c: Record<string, number> = {}
      for (const r of (data as { issue_id: string }[]) ?? []) c[r.issue_id] = (c[r.issue_id] ?? 0) + 1
      setCounts(c)
    })
  }, [projectId, issues])

  if (!issues) return <Spinner />
  const done = (i: Issue) => i.status === 'resuelta' || i.status === 'cerrada'
  const list = issues.filter((i) => (filter === 'todos' || i.kind === filter) && (showClosed || !done(i)))
  const closedCount = issues.filter((i) => (filter === 'todos' || i.kind === filter) && done(i)).length
  const chip = (f: Filter, label: string) => (
    <button key={f} onClick={() => setFilter(f)}
      className={`min-h-9 rounded-full px-3.5 text-sm font-medium ${filter === f ? 'bg-gable-800 text-white' : 'bg-white text-gable-800 ring-1 ring-sand-200'}`}>{label}</button>
  )

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {chip('todos', 'Todos')}{chip('decision', 'Decisiones')}{chip('incidencia', 'Incidencias')}
        {staff && (
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => setCreating('decision')}>+ Decisión</Button>
            <Button onClick={() => setCreating('incidencia')}>+ Incidencia</Button>
          </div>
        )}
      </div>

      <ul className="mt-4 space-y-3">
        {list.map((i) => (
          <li key={i.id}>
            <Link to={`${basePath}/${i.id}`} className="flex gap-3 rounded-xl bg-white p-3 ring-1 ring-sand-200 transition hover:shadow-md sm:p-4">
              {i.photo_path
                ? <MediaImage path={i.photo_path} className="h-16 w-16 shrink-0 rounded-lg sm:h-20 sm:w-20" />
                : <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-2xl sm:h-20 sm:w-20 ${i.kind === 'decision' ? 'bg-gable-50' : 'bg-clay-100'}`}>{i.kind === 'decision' ? '🎨' : '⚠️'}</span>}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-gable-700/70">{KIND_LABEL[i.kind]} #{i.number}</span>
                  <Badge tone={statusTone(i.status)}>{statusLabel(i.kind, i.status)}</Badge>
                  {staff && !clientOnly && (i.client_visible ? <Badge tone="green">Con el propietario</Badge> : <Badge tone="gray">Interno</Badge>)}
                  {(i.priority === 'alta' || i.priority === 'urgente') && i.kind === 'incidencia' && <Badge tone="clay">{PRIORITY_LABEL[i.priority]}</Badge>}
                </div>
                <p className="mt-1 font-semibold leading-snug">{i.title}</p>
                <p className="mt-0.5 text-sm text-gable-700">
                  💬 {counts[i.id] ?? 0} · {relativeShort(i.updated_at)}{i.due_date && ` · antes del ${formatDate(i.due_date, 'short')}`}
                </p>
              </div>
            </Link>
          </li>
        ))}
        {list.length === 0 && (
          <li className="rounded-xl bg-white p-6 text-center text-gable-700 ring-1 ring-sand-200">
            {clientOnly ? 'No hay nada pendiente contigo. Cuando el equipo te consulte algo (azulejos, colores, incidencias) aparecerá aquí.' : 'No hay hilos abiertos.'}
          </li>
        )}
      </ul>
      {closedCount > 0 && (
        <button className="mt-4 text-sm text-gable-700 underline" onClick={() => setShowClosed(!showClosed)}>
          {showClosed ? 'Ocultar cerrados' : `Ver ${closedCount} acordado${closedCount > 1 ? 's' : ''} o cerrado${closedCount > 1 ? 's' : ''}`}
        </button>
      )}
      {creating && (
        <NewThread projectId={projectId} kind={creating} onClose={() => setCreating(null)}
          onCreated={async (id) => { setCreating(null); await reload(); navigate(`${basePath}/${id}`) }} />
      )}
    </div>
  )
}

export function NewThread({ projectId, kind, onClose, onCreated }: { projectId: string; kind: IssueKind; onClose: () => void; onCreated: (id: string) => void }) {
  const me = useAuth().session?.user.id
  const { milestones } = useMilestones(projectId)
  const decision = kind === 'decision'
  const [f, setF] = useState({ title: '', description: '', priority: 'media' as IssuePriority, due: '', milestone: '', visible: decision })
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const id = crypto.randomUUID()
      const { error } = await supabase.from('issues').insert({
        id, project_id: projectId, kind, title: f.title.trim(), description: f.description.trim() || null, priority: f.priority,
        due_date: f.due || null, milestone_id: f.milestone || null, client_visible: f.visible, created_by: me,
      })
      if (error) throw new Error(error.message)
      // La foto va en la carpeta del hilo, que solo admite subidas cuando el hilo ya existe.
      if (file) {
        const { path } = await uploadMedia(projectId, `issues/${id}`, file)
        await supabase.from('issues').update({ photo_path: path }).eq('id', id)
      }
      onCreated(id)
    } catch (err) {
      setError((err as Error).message); setBusy(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <h3 className="text-lg font-semibold">{decision ? 'Nueva decisión con el propietario' : 'Nueva incidencia'}</h3>
        <Field label="Título"><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })}
          placeholder={decision ? 'Azulejo del baño principal' : 'Humedad en el muro del patio'} /></Field>
        <Field label={decision ? 'Qué hay que decidir' : 'Descripción'}>
          <textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })}
            className="w-full rounded-lg border border-sand-200 px-3 py-2 text-base outline-none focus:border-gable-700"
            placeholder={decision ? 'Te dejamos las opciones. Necesitamos la elección antes del…' : 'Qué pasa, dónde y qué proponemos'} />
        </Field>
        <Field label="Foto (opcional)"><input type="file" accept="image/*" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {!decision && (
            <Field label="Prioridad">
              <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as IssuePriority })}>
                {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
          )}
          <Field label={decision ? 'Decidir antes del' : 'Resolver antes del'}><Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
          <Field label="Fase">
            <Select value={f.milestone} onChange={(e) => setF({ ...f, milestone: e.target.value })}>
              <option value="">—</option>
              {(milestones ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-gable-800" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} />
          <span>Compartir con el propietario <span className="block text-xs text-gable-700">Podrá verlo y comentar. Si no, queda solo para el equipo.</span></span>
        </label>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Creando…' : 'Crear'}</Button>
        </div>
      </form>
    </div>
  )
}

/** Conversación de un hilo, con burbujas, fotos y controles de estado para el equipo. */
export function ThreadView({ projectId, issueId, backTo, canEdit, staff }: {
  projectId: string; issueId: string; backTo: string; canEdit: boolean; staff: boolean
}) {
  const me = useAuth().session?.user.id
  const people = useProjectPeople(projectId)
  const [issue, setIssue] = useState<Issue | null | undefined>(undefined)
  const [comments, setComments] = useState<IssueComment[]>([])
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [{ data: i }, { data: c }] = await Promise.all([
      supabase.from('issues').select('*').eq('id', issueId).maybeSingle(),
      supabase.from('issue_comments').select('*').eq('issue_id', issueId).order('created_at'),
    ])
    setIssue((i as Issue) ?? null)
    setComments((c as IssueComment[]) ?? [])
  }, [issueId])
  useEffect(() => { void reload() }, [reload])
  useProjectChanges('issue_comments', projectId, () => void reload())

  async function update(patch: Partial<Issue>) {
    const { error } = await supabase.from('issues').update(patch).eq('id', issueId)
    if (error) setError(error.message)
    await reload()
  }
  async function send(text: string, file: File | null) {
    setError(null)
    try {
      const photo_path = file ? (await uploadMedia(projectId, `issues/${issueId}`, file)).path : null
      const { error } = await supabase.from('issue_comments').insert({ issue_id: issueId, project_id: projectId, author_id: me, body: text || null, photo_path })
      if (error) throw new Error(error.message)
      // Volver a "en conversación" si el propietario contesta en una decisión pendiente.
      await reload()
      return true
    } catch { setError('No se ha podido enviar.'); return false }
  }

  if (issue === undefined) return <Spinner />
  if (issue === null) return <Alert tone="error">Este hilo no existe o no tienes acceso.</Alert>
  const author = issue.created_by ? people[issue.created_by] : null
  const decision = issue.kind === 'decision'
  const open = issue.status === 'abierta' || issue.status === 'en_curso'

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-sand-200">
      <div className="border-b border-sand-200 p-4 sm:p-5">
        <Link to={backTo} className="text-sm text-gable-700 underline">← Todos los hilos</Link>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-gable-700/70">{KIND_LABEL[issue.kind]} #{issue.number}</span>
          <Badge tone={statusTone(issue.status)}>{statusLabel(issue.kind, issue.status)}</Badge>
          {staff && (issue.client_visible ? <Badge tone="green">Con el propietario</Badge> : <Badge tone="gray">Interno</Badge>)}
          {!decision && <Badge tone={issue.priority === 'alta' || issue.priority === 'urgente' ? 'clay' : 'neutral'}>Prioridad {PRIORITY_LABEL[issue.priority].toLowerCase()}</Badge>}
        </div>
        <h2 className="mt-1 font-display text-2xl font-semibold leading-tight">{issue.title}</h2>
        <p className="mt-1 text-sm text-gable-700">
          {author ? `${author.name} · ${ROLE_SHORT[author.role]} · ` : ''}{formatDate(issue.created_at.slice(0, 10))}
          {issue.due_date && <> · <strong>{decision ? 'Decidir' : 'Resolver'} antes del {formatDate(issue.due_date)}</strong></>}
        </p>
        {issue.description && <p className="mt-3 text-[15px]"><Linkified text={issue.description} /></p>}
        {issue.photo_path && <MediaImage path={issue.photo_path} className="mt-3 max-h-80 w-full rounded-lg sm:w-auto" onClick={setLightbox} />}

        {canEdit && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {decision && open && <Button onClick={() => void update({ status: 'resuelta' })}>✓ Marcar como acordada</Button>}
            {!decision && open && <Button onClick={() => void update({ status: 'resuelta' })}>✓ Marcar como resuelta</Button>}
            {!open && <Button variant="secondary" onClick={() => void update({ status: 'abierta' })}>Reabrir</Button>}
            <div className="w-52"><Select aria-label="Estado" value={issue.status} onChange={(e) => void update({ status: e.target.value as IssueStatus })}>
              {(['abierta', 'en_curso', 'resuelta', 'cerrada'] as IssueStatus[]).map((s) => <option key={s} value={s}>{statusLabel(issue.kind, s)}</option>)}
            </Select></div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-gable-800" checked={issue.client_visible} onChange={(e) => void update({ client_visible: e.target.checked })} />
              Compartido con el propietario
            </label>
          </div>
        )}
      </div>

      <div className="chat-bg max-h-[60dvh] min-h-48 space-y-2 overflow-y-auto px-3 py-4">
        {comments.length === 0 && <p className="mx-auto max-w-xs rounded-lg bg-white/90 p-3 text-center text-sm text-gable-700">{decision ? 'Comenta las opciones, sube fotos de muestras o del showroom.' : 'Aún no hay comentarios.'}</p>}
        {comments.map((c, idx) => {
          const mine = c.author_id === me
          const a = people[c.author_id]
          const prev = comments[idx - 1]
          const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(c.created_at).toDateString()
          return (
            <div key={c.id}>
              {newDay && <div className="my-2 flex justify-center"><span className="rounded-md bg-white/90 px-3 py-1 text-xs font-medium text-gable-700 shadow-sm">{dayLabel(c.created_at)}</span></div>}
              <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-xl px-2.5 py-1.5 text-[15px] shadow-sm ${mine ? 'rounded-tr-sm bg-[#DCF1E4]' : 'rounded-tl-sm bg-white'}`}>
                  {!mine && a && <p className="mb-0.5 text-xs font-semibold text-gable-700">{a.name} <span className="font-normal text-gable-700/60">· {ROLE_SHORT[a.role]}</span></p>}
                  {c.photo_path && <MediaImage path={c.photo_path} className="mb-1 max-h-64 w-full min-w-48 rounded-lg" onClick={setLightbox} />}
                  {c.body && <Linkified text={c.body} className="block" />}
                  <span className="float-right ml-3 mt-1 text-[11px] text-gable-700/60">{formatTime(c.created_at)}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <Composer onSend={send} placeholder={decision ? 'Escribe tu opinión o sube una foto' : 'Escribe un comentario'} />
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </div>
  )
}
