import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Badge, Button, Field, Input, Select, Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { uploadMedia } from '../lib/media'
import { useProjectPeople } from '../lib/profiles'
import { supabase } from '../lib/supabase'
import type { Issue, IssueKind, IssuePriority, IssueStatus } from '../lib/types'
import { TopicBubble, TopicConversation, useLastComments } from './Topic'
import { defaultState, matchState, StatePill, StateTabs, topicState, type StateFilter } from './status'
import { groupByZone, paperworkZone, TOPIC_CLASSES, useZones, WHOLE_HOUSE, zoneIcon, ZoneHeader, ZonePicker, type TopicClass } from './zones'
import { KIND_LABEL, PRIORITY_LABEL, ROLE_SHORT, statusLabel, useIssues, useMilestones } from './data'

type Filter = 'todos' | IssueKind

/** Lista de hilos: incidencias de reforma y decisiones con el propietario (azulejos, colores…). */
export function ThreadList({ projectId, basePath, staff, clientOnly = false }: {
  projectId: string; basePath: string; staff: boolean; clientOnly?: boolean
}) {
  const { issues, reload } = useIssues(projectId, clientOnly)
  const [filter, setFilter] = useState<Filter>('todos')
  const [state, setState] = useState<StateFilter | null>(null)
  const [creating, setCreating] = useState<IssueKind | null>(null)
  const info = useLastComments(projectId, [issues])
  const people = useProjectPeople(projectId)
  const me = useAuth().session?.user.id
  const navigate = useNavigate()
  const { zones } = useZones(projectId)

  if (!issues) return <Spinner />
  const ofKind = issues.filter((i) => filter === 'todos' || i.kind === filter)
  const st = state ?? defaultState(ofKind)
  const rank = (i: Issue) => ({ pendiente: 0, en_marcha: 1, cerrado: 2 })[topicState(i.status)]
  const list = ofKind.filter(matchState(st)).sort((a, b) => rank(a) - rank(b))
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

      <div className="mt-4"><StateTabs items={ofKind} value={st} onChange={setState} owner={clientOnly} /></div>
      <div className="mt-4 space-y-6">
        {groupByZone(list, zones).map((g) => (
          <section key={g.key} className="animate-rise">
            <ZoneHeader group={g} />
            <ul className="mt-3 space-y-4">
              {g.items.map((i) => (
                <li key={i.id}>
                  <Link to={`${basePath}/${i.id}`} className="block">
                    <TopicBubble issue={i} people={people} info={info[i.id]} me={me} showInternal={staff && !clientOnly} owner={clientOnly} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {list.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-gable-700 ring-1 ring-sand-200">
            {st === 'pendiente' ? (clientOnly ? 'No hay nada pendiente contigo. Cuando el equipo te consulte algo (azulejos, colores, incidencias) aparecerá aquí.' : 'No hay nada pendiente.') : st === 'en_marcha' ? 'No hay nada en marcha.' : st === 'cerrado' ? 'Todavía no se ha cerrado nada.' : 'No hay hilos.'}
          </p>
        )}
      </div>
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
  const { zones, reload: reloadZones } = useZones(projectId)
  const decision = kind === 'decision'
  const [f, setF] = useState({ title: '', description: '', priority: 'media' as IssuePriority, due: '', milestone: '', zone: '', visible: decision })
  const [cls, setCls] = useState<TopicClass>('estancia')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const id = crypto.randomUUID()
      const zoneId = cls === 'estancia' ? f.zone || null : await paperworkZone(projectId, zones, cls)
      const { error } = await supabase.from('issues').insert({
        id, project_id: projectId, kind, title: f.title.trim(), description: f.description.trim() || null, priority: f.priority,
        due_date: f.due || null, milestone_id: f.milestone || null, zone_id: zoneId, client_visible: f.visible, created_by: me,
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
        <fieldset>
          <legend className="text-sm font-medium">¿De qué trata?</legend>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Clasificación del tema">
            {TOPIC_CLASSES.map((c) => (
              <button key={c.key} type="button" role="radio" aria-checked={cls === c.key} onClick={() => setCls(c.key)}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-center text-xs font-medium leading-tight ring-1 transition ${cls === c.key ? 'bg-gable-800 text-white ring-gable-800' : 'bg-white text-gable-800 ring-sand-200 hover:bg-sand-50'}`}>
                <span className="text-base" aria-hidden>{c.icon}</span>{c.label}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label="Título"><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })}
          placeholder={decision ? 'Azulejo del baño principal' : 'Humedad en el muro del patio'} /></Field>
        <Field label={decision ? 'Qué hay que decidir' : 'Descripción'}>
          <textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })}
            className="w-full rounded-lg border border-sand-200 px-3 py-2 text-base outline-none focus:border-gable-700"
            placeholder={decision ? 'Te dejamos las opciones. Necesitamos la elección antes del…' : 'Qué pasa, dónde y qué proponemos'} />
        </Field>
        {cls === 'estancia' && <Field label="Estancia"><ZonePicker projectId={projectId} zones={zones} value={f.zone} onChange={(zone) => setF((x) => ({ ...x, zone }))} onCreated={() => void reloadZones()} /></Field>}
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
  const people = useProjectPeople(projectId)
  const [issue, setIssue] = useState<Issue | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const { data } = await supabase.from('issues').select('*').eq('id', issueId).maybeSingle()
    setIssue((data as Issue) ?? null)
  }, [issueId])
  useEffect(() => { void reload() }, [reload])
  const { zones, reload: reloadZones } = useZones(projectId)

  async function update(patch: Partial<Issue>) {
    const { error } = await supabase.from('issues').update(patch).eq('id', issueId)
    if (error) setError(error.message)
    await reload()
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
          {(() => { const z = zones?.find((x) => x.id === issue.zone_id); return <Badge tone="neutral">{zoneIcon(z?.name)} {z?.name ?? WHOLE_HOUSE}</Badge> })()}
          <StatePill kind={issue.kind} status={issue.status} owner={!staff} />
          {staff && (issue.client_visible ? <Badge tone="green">Con el propietario</Badge> : <Badge tone="gray">Interno</Badge>)}
          {!decision && <Badge tone={issue.priority === 'alta' || issue.priority === 'urgente' ? 'clay' : 'neutral'}>Prioridad {PRIORITY_LABEL[issue.priority].toLowerCase()}</Badge>}
        </div>
        <h2 className="mt-1 font-display text-2xl font-semibold leading-tight">{issue.title}</h2>
        <p className="mt-1 text-sm text-gable-700">
          {author ? `${author.name} · ${ROLE_SHORT[author.role]} · ` : ''}{formatDate(issue.created_at.slice(0, 10))}
          {issue.due_date && <> · <strong>{decision ? 'Decidir' : 'Resolver'} antes del {formatDate(issue.due_date)}</strong></>}
        </p>
        {canEdit && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {decision && open && <Button onClick={() => void update({ status: 'resuelta' })}>✓ Marcar como acordada</Button>}
            {!decision && open && <Button onClick={() => void update({ status: 'resuelta' })}>✓ Marcar como resuelta</Button>}
            {!open && <Button variant="secondary" onClick={() => void update({ status: 'abierta' })}>Reabrir</Button>}
            <div className="w-52"><Select aria-label="Estado" value={issue.status} onChange={(e) => void update({ status: e.target.value as IssueStatus })}>
              {(['abierta', 'en_curso', 'resuelta', 'cerrada'] as IssueStatus[]).map((s) => <option key={s} value={s}>{statusLabel(issue.kind, s)}</option>)}
            </Select></div>
            <div className="w-52"><ZonePicker projectId={projectId} zones={zones} value={issue.zone_id ?? ''} onChange={(zone) => void update({ zone_id: zone || null })} onCreated={() => void reloadZones()} /></div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-gable-800" checked={issue.client_visible} onChange={(e) => void update({ client_visible: e.target.checked })} />
              Compartido con el propietario
            </label>
          </div>
        )}
      </div>

      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <div className="p-3 sm:p-4"><TopicConversation projectId={projectId} issue={issue} people={people} onChanged={() => void reload()} /></div>
    </div>
  )
}
