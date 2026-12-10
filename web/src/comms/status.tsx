import type { Issue, IssueKind, IssueStatus } from '../lib/types'

/** Tres estados que se entienden de un vistazo: pendiente, en marcha y cerrado. */
export type TopicState = 'pendiente' | 'en_marcha' | 'cerrado'
export const topicState = (s: IssueStatus): TopicState => (s === 'abierta' ? 'pendiente' : s === 'en_curso' ? 'en_marcha' : 'cerrado')

export function stateLabel(kind: IssueKind, st: TopicState, owner = false) {
  if (kind === 'decision') return { pendiente: owner ? 'Te toca decidir' : 'Pendiente de decidir', en_marcha: 'En conversación', cerrado: 'Decidido' }[st]
  return { pendiente: 'Pendiente', en_marcha: 'En curso', cerrado: 'Resuelto' }[st]
}

export const STATE_STYLE: Record<TopicState, { pill: string; dot: string; stripe: string; icon: string; bar: string }> = {
  pendiente: { pill: 'bg-clay-500 text-white', dot: 'bg-clay-500', stripe: 'before:bg-clay-500', icon: '●', bar: 'bg-clay-500' },
  en_marcha: { pill: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300', dot: 'bg-amber-400', stripe: 'before:bg-amber-400', icon: '◐', bar: 'bg-amber-400' },
  cerrado: { pill: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500', stripe: 'before:bg-emerald-500', icon: '✓', bar: 'bg-emerald-500' },
}

export function StatePill({ kind, status, owner }: { kind: IssueKind; status: IssueStatus; owner?: boolean }) {
  const st = topicState(status)
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATE_STYLE[st].pill}`}>
      <span aria-hidden>{STATE_STYLE[st].icon}</span>{stateLabel(kind, st, owner)}
    </span>
  )
}

export type StateFilter = TopicState | 'todos'

/** Resumen + pestañas: «3 pendientes · 2 en conversación · 5 cerrados», con barra segmentada. */
export function StateTabs({ items, value, onChange, owner }: { items: Issue[]; value: StateFilter; onChange: (v: StateFilter) => void; owner?: boolean }) {
  const n = { pendiente: 0, en_marcha: 0, cerrado: 0 }
  for (const i of items) n[topicState(i.status)]++
  const total = items.length
  const tab = (v: StateFilter, label: string, count: number, dot?: string) => (
    <button key={v} onClick={() => onChange(v)} aria-pressed={value === v}
      className={`flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-1.5 text-[13px] font-medium transition sm:gap-1.5 sm:px-2 sm:text-sm ${value === v ? 'bg-white text-gable-900 shadow-sm ring-1 ring-sand-200' : 'text-gable-700 hover:text-gable-900'}`}>
      {dot && <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden />}
      <span className="truncate">{label}</span>
      <span className={`tabular shrink-0 rounded-full px-1.5 text-xs ${value === v ? 'bg-sand-100' : 'bg-white/60'}`}>{count}</span>
    </button>
  )
  return (
    <div>
      {total > 0 && (
        <div className="mb-2 flex items-center gap-3">
          <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-sand-100" role="img" aria-label={`${n.cerrado} de ${total} cerrados`}>
            {(['cerrado', 'en_marcha', 'pendiente'] as TopicState[]).map((s) => n[s] > 0 && (
              <span key={s} className={`animate-grow h-full ${STATE_STYLE[s].bar}`} style={{ width: `${(n[s] / total) * 100}%` }} />
            ))}
          </div>
          <span className="tabular shrink-0 text-xs font-medium text-gable-700">{n.cerrado} de {total} cerrados</span>
        </div>
      )}
      <div className="flex gap-1 rounded-2xl bg-sand-100 p-1" role="group" aria-label="Filtrar por estado">
        {tab('pendiente', owner ? 'Pendientes' : 'Pendientes', n.pendiente, STATE_STYLE.pendiente.dot)}
        {tab('en_marcha', 'En marcha', n.en_marcha, STATE_STYLE.en_marcha.dot)}
        {tab('cerrado', 'Cerrados', n.cerrado, STATE_STYLE.cerrado.dot)}
        {tab('todos', 'Todos', total)}
      </div>
    </div>
  )
}

export const matchState = (f: StateFilter) => (i: Issue) => f === 'todos' || topicState(i.status) === f
/** Pestaña inicial: la primera que tenga algo, empezando por lo pendiente. */
export function defaultState(items: Issue[] | null): StateFilter {
  if (!items) return 'pendiente'
  for (const s of ['pendiente', 'en_marcha', 'cerrado'] as TopicState[]) if (items.some((i) => topicState(i.status) === s)) return s
  return 'todos'
}
