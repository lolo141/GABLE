import { useEffect, useState } from 'react'
import { Link, useLocation, useOutletContext } from 'react-router-dom'
import { Alert, Button, Spinner } from '../../components/ui'
import { downloadText, toBC3, toCSV } from '../../lib/bc3'
import { formatDate, formatEUR } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { Budget, BudgetItem } from '../../lib/types'
import type { useProject } from '../useProject'
import { nodesToTree, useBudgets, useBudgetTree, type ChapterNode } from './data'

type Ctx = ReturnType<typeof useProject>
const SOURCE: Record<Budget['source'], string> = { bc3: 'BC3', manual: 'Manual', copia: 'Copia' }
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
const addDays = (iso: string, d: number) => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toLocaleDateString('sv-SE') }

/** Presupuesto de la reforma: versiones, árbol de capítulos y partidas editable, exportaciones. */
export default function BudgetPage() {
  const { project, canEdit, reload: reloadProject } = useOutletContext<Ctx>()
  const p = project!
  const location = useLocation()
  const { budgets, reload } = useBudgets(p.id)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const current = budgets?.find((b) => b.is_current) ?? budgets?.[0] ?? null
  const budget = budgets?.find((b) => b.id === selectedId) ?? current
  const { tree, reload: reloadTree } = useBudgetTree(budget?.id ?? null)
  const [flash, setFlash] = useState<string | null>((location.state as { flash?: string } | null)?.flash ?? null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 4000); return () => clearTimeout(t) } }, [flash])

  if (!budgets || !tree) return <Spinner />
  const vat = Number(p.vat_pct)
  const total = Number(budget?.total_amount ?? 0)
  const editable = canEdit && !!budget

  async function refresh() { await Promise.all([reload(), reloadTree(), reloadProject()]) }
  async function blank() {
    const { error } = await supabase.rpc('import_budget', { p_project: p.id, p_name: 'Presupuesto', p_source: 'manual', p_meta: {}, p_make_current: true,
      p_tree: [{ code: '01', title: 'Capítulo 1', chapters: [], items: [{ code: '01.01', unit: 'ud', short_description: 'Nueva partida', quantity: 1, unit_price: 0 }] }] })
    if (error) return setError(error.message)
    await refresh()
  }
  async function copy() {
    const { data, error } = await supabase.rpc('copy_budget', { p_budget: budget!.id })
    if (error) return setError(error.message)
    await reload(); setSelectedId(data as string); setFlash('Copia creada. Puedes editarla sin tocar la vigente.')
  }
  async function makeCurrent() {
    const { error } = await supabase.rpc('set_current_budget', { p_budget: budget!.id })
    if (error) return setError(error.message)
    await refresh(); setFlash(`Versión ${budget!.version} vigente. Contrato: ${formatEUR(budget!.total_amount)} sin IVA.`)
  }
  async function addChapter() {
    const n = tree!.length + 1
    const code = String(n).padStart(2, '0')
    await supabase.from('budget_chapters').insert({ budget_id: budget!.id, project_id: p.id, code, title: `Capítulo ${n}`, sort: n })
    await reloadTree()
    setOpen(new Set(open).add(code))
  }
  async function createPhase(c: ChapterNode) {
    const { data } = await supabase.from('milestones').select('sort, end_date').eq('project_id', p.id).is('deleted_at', null)
    const ms = (data as { sort: number; end_date: string }[]) ?? []
    const start = ms.length ? addDays(ms.map((m) => m.end_date).sort().at(-1)!, 1) : (p.start_date ?? new Date().toLocaleDateString('sv-SE'))
    const { error } = await supabase.from('milestones').insert({
      project_id: p.id, name: c.title, start_date: start, end_date: addDays(start, 13), weight: 2,
      sort: Math.max(-1, ...ms.map((m) => m.sort)) + 1, client_visible: true,
    })
    setFlash(error ? `No se pudo crear la fase: ${error.message}` : `Fase «${c.title}» añadida al plan (2 semanas desde el ${formatDate(start, 'short')}).`)
  }
  const exportName = `${slug(p.name)}-v${budget?.version ?? 1}`

  return (
    <div className="space-y-5">
      {flash && <div className="animate-pop fixed inset-x-0 top-4 z-50 mx-auto w-fit max-w-[92vw] rounded-full bg-gable-800 px-4 py-2 text-sm font-medium text-white shadow-lg">{flash}</div>}
      {error && <Alert tone="error">{error}</Alert>}

      {!budget ? (
        <div className="rounded-3xl bg-white p-8 text-center ring-1 ring-sand-200">
          <p className="text-4xl" aria-hidden>📊</p>
          <h2 className="mt-2 font-display text-2xl font-semibold">Aún no hay presupuesto</h2>
          <p className="mx-auto mt-1 max-w-md text-gable-700">Importa el BC3 de Presto o Arquímedes y tendrás los capítulos y partidas de la reforma, el importe de contrato y la base para certificar.</p>
          {canEdit && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link to="importar"><Button size="lg">Importar BC3</Button></Link>
              <Button size="lg" variant="secondary" onClick={() => void blank()}>Empezar en blanco</Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="rounded-3xl bg-gable-800 p-5 text-white">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-white/70">{budget.name}</span>
                {budget.is_current ? <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium">Vigente</span> : <span className="rounded-full bg-clay-500 px-2 py-0.5 text-xs font-medium">Borrador</span>}
              </div>
              <p className="mt-2 text-xs text-white/70">Ejecución material, sin IVA</p>
              <p className="tabular font-display text-4xl font-semibold leading-tight">{formatEUR(total)}</p>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-white/80">
                <span>IVA {vat} %: <strong className="tabular text-white">{formatEUR(Math.round(total * vat) / 100)}</strong></span>
                <span>Total con IVA: <strong className="tabular text-white">{formatEUR(Math.round(total * (100 + vat)) / 100)}</strong></span>
              </div>
            </div>
            <div className="flex flex-wrap content-start gap-2 lg:w-64 lg:flex-col">
              {canEdit && <Link to="importar" className="lg:w-full"><Button className="w-full">📄 Importar BC3</Button></Link>}
              <Button variant="secondary" className="lg:w-full" onClick={() => downloadText(`${exportName}.csv`, toCSV(nodesToTree(tree), vat), 'text/csv;charset=utf-8')}>Exportar a Excel</Button>
              <Button variant="secondary" className="lg:w-full" onClick={() => downloadText(`${exportName}.bc3`, toBC3(budget.name, nodesToTree(tree)), 'application/octet-stream')}>Exportar BC3</Button>
              {canEdit && <Button variant="secondary" className="lg:w-full" onClick={() => void copy()}>Hacer una copia</Button>}
            </div>
          </div>

          {budgets.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Versiones">
              {budgets.map((b) => (
                <button key={b.id} onClick={() => setSelectedId(b.id)} aria-pressed={b.id === budget.id}
                  className={`shrink-0 rounded-2xl px-3 py-2 text-left text-sm transition ${b.id === budget.id ? 'bg-gable-800 text-white' : 'bg-white ring-1 ring-sand-200 hover:bg-sand-50'}`}>
                  <span className="block font-medium">v{b.version} · {SOURCE[b.source]}{b.is_current ? ' · vigente' : ''}</span>
                  <span className={`tabular block text-xs ${b.id === budget.id ? 'text-white/70' : 'text-gable-700'}`}>{formatEUR(b.total_amount)} · {formatDate(b.created_at, 'short')}</span>
                </button>
              ))}
            </div>
          )}
          {!budget.is_current && canEdit && (
            <Alert>
              Estás viendo la versión {budget.version}, que no es la vigente. Puedes editarla sin afectar al contrato.{' '}
              <button className="font-semibold underline" onClick={() => void makeCurrent()}>Usar esta como vigente</button>
            </Alert>
          )}
          {budget.is_current && canEdit && <p className="text-sm text-gable-700">Al editar la versión vigente, el importe de contrato se actualiza solo. Para probar cambios sin tocarlo, haz una copia.</p>}

          <ul className="space-y-3">
            {tree.map((c, k) => (
              <ChapterCard key={c.id} c={c} total={total} depth={0} delay={k * 40} editable={editable} open={open} setOpen={setOpen}
                onChanged={() => void refresh()} onCreatePhase={canEdit ? () => void createPhase(c) : undefined} />
            ))}
          </ul>
          {editable && <button className="w-full rounded-2xl border-2 border-dashed border-sand-200 py-3 text-sm font-medium text-gable-700 hover:bg-white" onClick={() => void addChapter()}>+ Añadir capítulo</button>}
        </>
      )}
    </div>
  )
}

function ChapterCard({ c, total, depth, delay, editable, open, setOpen, onChanged, onCreatePhase }: {
  c: ChapterNode; total: number; depth: number; delay: number; editable: boolean
  open: Set<string>; setOpen: (s: Set<string>) => void; onChanged: () => void; onCreatePhase?: () => void
}) {
  const isOpen = open.has(c.id)
  const toggle = () => { const s = new Set(open); if (isOpen) s.delete(c.id); else s.add(c.id); setOpen(s) }
  const pct = total ? (Number(c.total_amount) / total) * 100 : 0
  const count = (n: ChapterNode): number => n.items.length + n.chapters.reduce((a, s) => a + count(s), 0)
  const [title, setTitle] = useState(c.title)

  async function saveTitle() {
    if (title.trim() && title !== c.title) { await supabase.from('budget_chapters').update({ title: title.trim() }).eq('id', c.id); onChanged() }
  }
  async function addItem() {
    const n = c.items.length + 1
    await supabase.from('budget_items').insert({ chapter_id: c.id, budget_id: c.budget_id, project_id: c.project_id, code: `${c.code}.${String(n).padStart(2, '0')}`, unit: 'ud', short_description: 'Nueva partida', quantity: 1, unit_price: 0, sort: n })
    onChanged()
  }
  async function remove() {
    if (!window.confirm(`¿Borrar el capítulo «${c.title}» y sus ${count(c)} partidas?`)) return
    await supabase.from('budget_chapters').delete().eq('id', c.id); onChanged()
  }

  return (
    <li style={{ animationDelay: `${delay}ms` }} className={`animate-rise ${depth ? '' : 'rounded-3xl bg-white ring-1 ring-sand-200'}`}>
      <button onClick={toggle} aria-expanded={isOpen} className={`flex w-full items-center gap-3 text-left ${depth ? 'rounded-2xl bg-sand-50 px-3 py-2' : 'p-4'}`}>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs transition ${isOpen ? 'rotate-90 bg-gable-800 text-white' : 'bg-sand-100 text-gable-800'}`} aria-hidden>▸</span>
        <span className="w-12 shrink-0 font-mono text-xs text-gable-700">{c.code}</span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${depth ? 'font-medium' : 'font-semibold'}`}>{c.title}</span>
          {!depth && <span className="mt-1 block h-1.5 rounded-full bg-sand-100"><span className="animate-grow block h-1.5 rounded-full bg-clay-500" style={{ width: `${pct}%` }} /></span>}
        </span>
        <span className="hidden text-xs text-gable-700 sm:inline">{count(c)} part. · {pct.toFixed(1).replace('.', ',')} %</span>
        <span className="tabular w-28 shrink-0 text-right font-semibold">{formatEUR(c.total_amount)}</span>
      </button>
      {isOpen && (
        <div className={depth ? 'mt-2 pl-4' : 'border-t border-sand-200 px-3 pb-4 pt-3 sm:px-4'}>
          {editable && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <input aria-label="Título del capítulo" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => void saveTitle()}
                className="min-h-9 min-w-0 flex-1 rounded-lg border border-sand-200 px-2 text-sm outline-none focus:border-gable-700" />
              {onCreatePhase && <button className="rounded-full bg-gable-50 px-3 py-1.5 text-xs font-medium text-gable-800 ring-1 ring-gable-100" onClick={onCreatePhase}>🗓️ Crear fase en el plan</button>}
              <button className="rounded-full px-3 py-1.5 text-xs font-medium text-clay-600 ring-1 ring-sand-200" onClick={() => void remove()}>Borrar</button>
            </div>
          )}
          {c.items.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] table-fixed text-sm">
                <thead><tr className="text-left text-xs text-gable-700">
                  <th className="w-14 py-1 pr-2 font-medium">Código</th><th className="py-1 pr-2 font-medium">Partida</th><th className="w-10 py-1 pr-2 font-medium">Ud</th>
                  <th className="w-20 py-1 pr-2 text-right font-medium">Cantidad</th><th className="w-24 py-1 pr-2 text-right font-medium">Precio</th><th className="w-24 py-1 text-right font-medium">Importe</th>
                </tr></thead>
                <tbody className="divide-y divide-sand-100">{c.items.map((i) => <ItemRow key={i.id} i={i} editable={editable} onChanged={onChanged} />)}</tbody>
              </table>
            </div>
          )}
          {c.chapters.length > 0 && (
            <ul className="mt-2 space-y-2">
              {c.chapters.map((s) => <ChapterCard key={s.id} c={s} total={total} depth={depth + 1} delay={0} editable={editable} open={open} setOpen={setOpen} onChanged={onChanged} />)}
            </ul>
          )}
          {editable && <button className="mt-2 text-sm font-medium text-gable-800 underline" onClick={() => void addItem()}>+ Añadir partida</button>}
        </div>
      )}
    </li>
  )
}

const parseNum = (s: string) => {
  const t = s.trim().replace(/\s|€/g, '')
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return t && Number.isFinite(n) && n >= 0 ? n : null
}
const fmt = (v: string | number, d: number) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d === 3 ? 0 : 2, maximumFractionDigits: d })

function ItemRow({ i, editable, onChanged }: { i: BudgetItem; editable: boolean; onChanged: () => void }) {
  const [q, setQ] = useState(fmt(i.quantity, 3))
  const [pr, setPr] = useState(fmt(i.unit_price, 4))
  const [desc, setDesc] = useState(i.short_description)
  const [saving, setSaving] = useState(false)
  async function save(patch: Partial<Record<'quantity' | 'unit_price' | 'short_description', unknown>>) {
    setSaving(true)
    await supabase.from('budget_items').update(patch).eq('id', i.id)
    setSaving(false); onChanged()
  }
  const cell = 'min-h-9 w-full rounded-md border border-transparent bg-transparent px-1.5 outline-none hover:border-sand-200 focus:border-gable-700 focus:bg-white'
  return (
    <tr className={saving ? 'opacity-60' : ''}>
      <td className="truncate py-1.5 pr-2 font-mono text-xs text-gable-700">{i.code}</td>
      <td className="py-1.5 pr-2" title={i.long_description ?? undefined}>
        {editable ? <input aria-label="Descripción" className={cell} value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc.trim() && desc !== i.short_description && void save({ short_description: desc.trim() })} />
          : <span className="block truncate">{i.short_description}</span>}
      </td>
      <td className="py-1.5 pr-2 text-gable-700">{i.unit}</td>
      <td className="py-1.5 pr-2 text-right">
        {editable ? <input aria-label={`Cantidad ${i.code}`} inputMode="decimal" className={`${cell} tabular text-right`} value={q} onChange={(e) => setQ(e.target.value)}
          onBlur={() => { const n = parseNum(q); if (n != null && n !== Number(i.quantity)) void save({ quantity: n }); else setQ(fmt(i.quantity, 3)) }} />
          : <span className="tabular">{fmt(i.quantity, 3)}</span>}
      </td>
      <td className="py-1.5 pr-2 text-right">
        {editable ? <input aria-label={`Precio ${i.code}`} inputMode="decimal" className={`${cell} tabular text-right`} value={pr} onChange={(e) => setPr(e.target.value)}
          onBlur={() => { const n = parseNum(pr); if (n != null && n !== Number(i.unit_price)) void save({ unit_price: n }); else setPr(fmt(i.unit_price, 4)) }} />
          : <span className="tabular">{fmt(i.unit_price, 4)}</span>}
      </td>
      <td className="tabular py-1.5 text-right font-medium">{formatEUR(i.amount)}</td>
    </tr>
  )
}
