import { useState, type DragEvent } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { Alert, Button, Field, Input } from '../../components/ui'
import { decodeBc3, parseBC3, toBC3, toTree, type Bc3Budget, type Bc3Chapter } from '../../lib/bc3'
import { formatEUR } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { useProject } from '../useProject'

type Ctx = ReturnType<typeof useProject>
const IS_DEMO = import.meta.env.VITE_DEMO === '1'

/** Importar un BC3: se lee en el navegador, se revisa y se guarda como versión nueva. */
export default function ImportBC3() {
  const { project, canEdit, reload: reloadProject } = useOutletContext<Ctx>()
  const p = project!
  const navigate = useNavigate()
  const [parsed, setParsed] = useState<(Bc3Budget & { fileName: string }) | null>(null)
  const [name, setName] = useState('')
  const [makeCurrent, setMakeCurrent] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)

  async function read(file: File) {
    setError(null)
    try {
      const { text, charset } = decodeBc3(await file.arrayBuffer())
      const b = parseBC3(text, charset)
      if (!b.itemCount) throw new Error('No hemos encontrado partidas en el fichero.')
      setParsed({ ...b, fileName: file.name }); setName(b.title)
    } catch (e) {
      setParsed(null); setError(`No hemos podido leer «${file.name}». ${(e as Error).message}`)
    }
  }
  async function sample() {
    const { SAMPLE_TREE } = await import('../../demo/sampleBudget')
    const text = toBC3('Presupuesto revisado tras la visita', SAMPLE_TREE, 'PZ42')
    await read(new File([text], 'ponzano42-revisado.bc3', { type: 'application/octet-stream' }))
  }
  function onDrop(e: DragEvent) {
    e.preventDefault(); setDrag(false)
    const f = e.dataTransfer.files?.[0]; if (f) void read(f)
  }
  async function confirm() {
    if (!parsed) return
    setBusy(true); setError(null)
    const { error } = await supabase.rpc('import_budget', {
      p_project: p.id, p_name: name, p_source: 'bc3', p_make_current: makeCurrent,
      p_meta: { file_name: parsed.fileName, program: parsed.program, charset: parsed.charset, items: parsed.itemCount, chapters: parsed.chapterCount, warnings: parsed.warnings },
      p_tree: toTree(parsed),
    })
    setBusy(false)
    if (error) return setError(error.message)
    await reloadProject()
    navigate(`/app/obras/${p.id}/presupuesto`, { state: { flash: `Presupuesto importado: ${parsed.itemCount} partidas, ${formatEUR(parsed.total)}` } })
  }

  if (!canEdit) return <Alert>Solo la dirección facultativa y el jefe de reforma pueden importar presupuestos.</Alert>

  return (
    <div className="max-w-3xl space-y-5">
      <Link to={`/app/obras/${p.id}/presupuesto`} className="text-sm text-gable-700 underline">← Volver al presupuesto</Link>
      <h2 className="font-display text-2xl font-semibold">Importar presupuesto BC3</h2>

      {!parsed && (
        <label onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-10 text-center transition ${drag ? 'border-gable-700 bg-gable-50' : 'border-sand-200 bg-white hover:bg-sand-50'}`}>
          <span className="text-4xl" aria-hidden>📄</span>
          <span className="mt-3 font-semibold">Arrastra aquí el fichero .bc3 o toca para elegirlo</span>
          <span className="mt-1 text-sm text-gable-700">Exportado desde Presto, Arquímedes, TCQ, Gest… (formato FIEBDC-3)</span>
          <input type="file" accept=".bc3,.BC3" className="sr-only" data-testid="bc3-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = '' }} />
        </label>
      )}
      {!parsed && IS_DEMO && <button className="text-sm font-medium text-gable-800 underline" onClick={() => void sample()}>Probar con un BC3 de ejemplo</button>}
      {error && <Alert tone="error">{error}</Alert>}

      {parsed && (
        <div className="animate-rise space-y-4">
          <div className="rounded-3xl bg-gable-800 p-5 text-white">
            <p className="text-sm text-white/70">{parsed.fileName}{parsed.program ? ` · ${parsed.program}` : ''}</p>
            <p className="mt-1 font-display text-3xl font-semibold tabular">{formatEUR(parsed.total)}</p>
            <p className="text-sm text-white/80">{parsed.chapterCount} capítulos · {parsed.itemCount} partidas · sin IVA</p>
          </div>
          {parsed.warnings.length > 0 && (
            <Alert>
              <strong>Revisa esto antes de importar:</strong>
              <ul className="mt-1 list-disc pl-5">{parsed.warnings.slice(0, 6).map((w, i) => <li key={i}>{w}</li>)}</ul>
            </Alert>
          )}
          <div className="rounded-3xl bg-white p-4 ring-1 ring-sand-200">
            <p className="mb-2 text-sm font-semibold">Capítulos</p>
            <ul className="divide-y divide-sand-200">{parsed.chapters.map((c) => <PreviewChapter key={c.code} c={c} total={parsed.total} />)}</ul>
          </div>
          <Field label="Nombre de esta versión"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-gable-800" checked={makeCurrent} onChange={(e) => setMakeCurrent(e.target.checked)} />
            <span>Usar como presupuesto vigente
              <span className="block text-sm text-gable-700">El importe de contrato de la reforma pasará de {formatEUR(p.contract_amount)} a {formatEUR(parsed.total)} (sin IVA). Las versiones anteriores se conservan.</span>
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" disabled={busy} onClick={() => void confirm()}>{busy ? 'Importando…' : `Importar ${parsed.itemCount} partidas`}</Button>
            <Button size="lg" variant="secondary" onClick={() => { setParsed(null); setError(null) }}>Elegir otro fichero</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function PreviewChapter({ c, total }: { c: Bc3Chapter; total: number }) {
  const count = (x: Bc3Chapter): number => x.items.length + x.chapters.reduce((a, s) => a + count(s), 0)
  const pct = total ? (c.total / total) * 100 : 0
  return (
    <li className="py-2">
      <div className="flex items-baseline gap-3">
        <span className="w-10 shrink-0 font-mono text-xs text-gable-700">{c.code}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
        <span className="text-xs text-gable-700">{count(c)} part.</span>
        <span className="tabular w-28 text-right text-sm font-semibold">{formatEUR(c.total)}</span>
      </div>
      <div className="ml-13 mt-1 h-1.5 rounded-full bg-sand-100"><div className="animate-grow h-1.5 rounded-full bg-clay-500" style={{ width: `${pct}%` }} /></div>
    </li>
  )
}
