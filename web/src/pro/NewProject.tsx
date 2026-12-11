import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, Select } from '../components/ui'
import { parseContract, pdfToText, type ContractData } from '../lib/contract'
import { formatDate, formatEUR, parseEURInput } from '../lib/format'
import { inviteToProject } from '../lib/invite'
import { uploadMedia } from '../lib/media'
import { toE164 } from '../lib/phone'
import { createPlan, dueDateFor, PAYMENT_METHODS, PAYMENT_PRESETS } from '../lib/projectSetup'
import { orgTemplates } from '../lib/branding'
import { supabase } from '../lib/supabase'
import type { ProjectRole, ProjectType } from '../lib/types'
import { planPhases } from '../lib/workTemplates'

const DEMO = import.meta.env.VITE_DEMO === '1'
const todayISO = () => new Date().toLocaleDateString('sv-SE')
const nextMonday = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return d.toLocaleDateString('sv-SE') }
const eurText = (n: number | null) => (n == null ? '' : n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

type Scope = 'integral' | 'parcial'
const STEPS = ['Contrato', 'La reforma', 'Precio y plazos', 'Pagos', 'Propietario', 'Revisar'] as const

/**
 * Alta de una reforma como entrevista al jefe de reforma. Todo parte del contrato firmado: se lee
 * el PDF, se rellenan las respuestas que se encuentran y el jefe de reforma solo corrige lo que falte.
 */
export default function NewProject() {
  const navigate = useNavigate()
  const { orgs, session, refresh } = useAuth()
  const [step, setStep] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [reading, setReading] = useState(false)
  const [contract, setContract] = useState<ContractData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const firstOrg = orgs[0]?.organizations
  const WORK_PACKAGES = useMemo(() => orgTemplates(firstOrg?.settings), [firstOrg?.settings])
  const presets = firstOrg?.settings?.payment_presets?.length ? firstOrg.settings.payment_presets : Object.values(PAYMENT_PRESETS)

  const [f, setF] = useState({
    org: orgs[0]?.org_id ?? '', role: 'jefe_obra' as ProjectRole, type: 'reforma' as ProjectType, scope: 'integral' as Scope,
    name: '', address: '', city: '', amount: '', vat: String(Number(firstOrg?.default_vat_pct ?? 10)), start: nextMonday(), weeks: '', end: '',
    method: firstOrg?.settings?.default_payment_method ?? 'transferencia', ownerName: '', ownerEmail: '', ownerPhone: '',
  })
  const [works, setWorks] = useState<string[]>(() => WORK_PACKAGES.filter((w) => w.preselect?.includes('reforma')).map((w) => w.key))
  const [payments, setPayments] = useState<{ pct: string; concept: string }[]>(() => presets[0].rows.map((r) => ({ pct: String(r.pct), concept: r.concept })))
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const fromContract = (k: string) => !!contract?.found.includes(k)

  const available = WORK_PACKAGES.filter((w) => w.types.includes(f.type))
  const plan = useMemo(() => planPhases(works.filter((k) => available.some((w) => w.key === k)).map((key) => {
    const w = WORK_PACKAGES.find((x) => x.key === key)!
    return { key, weeks: w.weeks, tasks: [...w.tasks] }
  }), f.start || todayISO(), WORK_PACKAGES), [works, f.start, available, WORK_PACKAGES])
  const planEnd = plan.length ? plan.reduce((a, x) => (x.end > a ? x.end : a), plan[0].end) : null
  const weeksEnd = f.weeks && f.start ? (() => { const d = new Date(f.start); d.setDate(d.getDate() + Number(f.weeks) * 7 - 1); return d.toLocaleDateString('sv-SE') })() : null
  const end = f.end || weeksEnd || planEnd
  const base = f.amount ? parseEURInput(f.amount) : null
  const baseNum = base ? Number(base) : 0
  const vat = Number(f.vat.replace(',', '.')) || 0
  const pctSum = Math.round(payments.reduce((a, p) => a + (Number(p.pct.replace(',', '.')) || 0), 0) * 100) / 100
  const payRows = payments.map((p) => {
    const pct = Number(p.pct.replace(',', '.')) || 0
    return { ...p, pctN: pct, amount: Math.round(baseNum * pct) / 100, due: dueDateFor(p.concept, plan, { signed: contract?.signedDate ?? null, start: f.start, end }) }
  })

  if (orgs.length === 0) {
    return <Card><p>Para crear una reforma primero necesitas una organización.</p><Link to="/app/organizacion" className="mt-3 inline-block underline">Crear organización</Link></Card>
  }

  function apply(c: ContractData, name: string) {
    setContract(c)
    const next = { ...f }
    if (c.address) next.address = c.address
    if (c.city) next.city = c.city
    next.name = c.address ? `Reforma ${c.address.replace(/^(?:calle|c\/)\s+(?:de\s+)?/i, '').split(',')[0]}` : name.replace(/\.pdf$/i, '')
    if (c.scope) next.scope = c.scope
    if (c.amountBase) next.amount = eurText(c.amountBase)
    if (c.vatPct != null) next.vat = String(c.vatPct)
    if (c.startDate) next.start = c.startDate
    if (c.endDate) next.end = c.endDate
    if (c.durationWeeks) next.weeks = String(c.durationWeeks)
    if (c.paymentMethod) next.method = c.paymentMethod
    if (c.ownerName) next.ownerName = c.ownerName
    if (c.ownerEmail) next.ownerEmail = c.ownerEmail
    if (c.ownerPhone) next.ownerPhone = c.ownerPhone
    setF(next)
    const r = WORK_PACKAGES.filter((w) => w.preselect?.includes('reforma')).map((w) => w.key)
    if (c.works.length) setWorks(c.scope === 'integral' ? [...new Set([...r, ...c.works])] : [...new Set([...c.works, 'entrega'])])
    if (c.payments.length) setPayments(c.payments.map((p) => ({ pct: String(p.pct), concept: p.concept })))
  }

  async function readContract(fl: File) {
    setError(null); setFile(fl); setReading(true)
    try {
      if (!/pdf$/i.test(fl.type) && !/\.pdf$/i.test(fl.name)) throw new Error('Sube el contrato en PDF.')
      const text = await pdfToText(fl)
      if (text.replace(/\s/g, '').length < 80) throw new Error('No hemos podido leer texto en el PDF (¿es una foto escaneada?). Sigue y rellena los datos a mano.')
      apply(parseContract(text), fl.name)
      setStep(1)
    } catch (e) { setError((e as Error).message) }
    setReading(false)
  }
  async function sample() {
    const url = (await import('../demo/contrato-ejemplo.pdf?url')).default
    const blob = await (await fetch(url)).blob()
    await readContract(new File([blob], 'Contrato firmado - Ríos Rosas 21.pdf', { type: 'application/pdf' }))
  }

  async function create() {
    setError(null)
    if (!f.name.trim()) { setStep(1); return setError('Ponle un nombre a la reforma.') }
    if (f.amount && base === null) { setStep(2); return setError('Importe no válido. Ejemplo: 64.800,00') }
    const phone = f.ownerPhone ? toE164(f.ownerPhone) : null
    if (f.ownerPhone && !phone) { setStep(4); return setError('Teléfono del propietario no válido.') }
    try {
      setBusy('Creando la reforma…')
      const { data: projectId, error } = await supabase.rpc('create_project', {
        p_org: f.org, p_name: f.name.trim(), p_type: f.type, p_my_role: f.role,
        p_address: f.address || null, p_city: f.city || null, p_province: null,
        p_start_date: f.start || null, p_planned_end_date: end, p_contract_amount: base ?? '0.00',
      })
      if (error || !projectId) throw new Error(error?.message ?? 'No se ha podido crear la reforma.')
      setBusy('Montando fases e hitos…')
      await createPlan(projectId, plan)
      setBusy('Guardando pagos…')
      const { error: e2 } = await supabase.rpc('setup_project', {
        p_project: projectId, p_scope: f.type === 'obra_nueva' ? null : f.scope, p_payment_method: f.method, p_vat_pct: vat,
        p_contract_signed_at: contract?.signedDate ?? null,
        p_contract_data: contract ? { file: file?.name ?? null, read: contract.found, owner_dni: contract.ownerDni } : null,
        p_payments: baseNum > 0 ? payRows.filter((p) => p.pctN > 0).map((p) => ({ concept: `${p.concept} (${p.pctN.toLocaleString('es-ES')} %)`, amount: p.amount, due_date: p.due })) : [],
        p_start_date: f.start || null, p_planned_end_date: end, p_current_phase: plan[0]?.pkg.name ?? null,
        p_next_milestone: plan[1]?.pkg.name ?? null, p_next_milestone_date: plan[1]?.start ?? null,
      })
      if (e2) throw new Error(e2.message)
      if (file) {
        setBusy('Guardando el contrato en Documentos…')
        const docId = crypto.randomUUID()
        const { error: e3 } = await supabase.from('documents').insert({ id: docId, project_id: projectId, title: 'Contrato de reforma firmado', category: 'contrato', client_visible: true, created_by: session!.user.id })
        if (!e3) {
          const up = await uploadMedia(projectId, `docs/${docId}`, file, { compress: false })
          await supabase.from('document_versions').insert({ document_id: docId, project_id: projectId, version_no: 1, storage_path: up.path, file_name: file.name,
            mime_type: up.mime, size_bytes: up.size, notes: 'Subido al crear la reforma', uploaded_by: session!.user.id })
        }
      }
      if (f.ownerEmail) {
        setBusy('Enviando el enlace al propietario…')
        const err = await inviteToProject({ projectId, email: f.ownerEmail, role: 'cliente', fullName: f.ownerName, phone, invitedBy: session!.user.id })
        if (err) console.warn('Invitación al propietario:', err)
      }
      await refresh()
      navigate(`/app/obras/${projectId}`, { state: { created: true } })
    } catch (e) { setError((e as Error).message); setBusy(null) }
  }

  const Badge = ({ k }: { k: string }) => fromContract(k) ? <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">del contrato</span> : null
  const next = () => { setError(null); setStep(Math.min(STEPS.length - 1, step + 1)); window.scrollTo({ top: 0 }) }
  const back = () => { setError(null); setStep(Math.max(0, step - 1)); window.scrollTo({ top: 0 }) }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-gable-700/70">Nueva reforma · paso {step + 1} de {STEPS.length}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">{['Empieza por el contrato firmado', '¿Qué se va a hacer?', 'Precio y plazos', '¿Cómo se va a pagar?', '¿Quién es el propietario?', 'Revisa y crea la reforma'][step]}</h1>
        <ol className="mt-3 flex gap-1" aria-label="Pasos">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <button type="button" disabled={i > step && !contract && i > 1} onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}
                className={`h-1.5 w-full rounded-full transition ${i < step ? 'bg-gable-700' : i === step ? 'bg-clay-500' : 'bg-sand-200'}`} aria-label={s} />
            </li>
          ))}
        </ol>
      </div>

      {step === 0 && (
        <Card className="space-y-4">
          <p className="text-gable-800">Sube el contrato de reforma firmado en PDF. Gable lo lee y rellena por ti el tipo de reforma, los trabajos, el precio, los plazos, los pagos y los datos del propietario. Después solo tienes que revisar.</p>
          <button type="button" onClick={() => input.current?.click()} disabled={reading}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const fl = e.dataTransfer.files?.[0]; if (fl) void readContract(fl) }}
            className="flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gable-700/30 bg-gable-50/50 p-6 text-center hover:bg-gable-50">
            <span className="text-4xl" aria-hidden>📄</span>
            <span className="font-semibold">{reading ? 'Leyendo el contrato…' : file ? file.name : 'Subir contrato firmado (PDF)'}</span>
            <span className="text-sm text-gable-700">Toca para elegirlo o arrástralo aquí. Se guardará en Documentos de la reforma.</span>
          </button>
          <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" data-testid="contract-file" onChange={(e) => { const fl = e.target.files?.[0]; e.target.value = ''; if (fl) void readContract(fl) }} />
          {DEMO && <Button type="button" variant="secondary" onClick={() => void sample()} disabled={reading}>Probar con un contrato de ejemplo</Button>}
          {error && <Alert tone="error">{error}</Alert>}
          <button type="button" className="text-sm text-gable-700 underline" onClick={() => { setError(null); setStep(1) }}>No tengo el contrato a mano: seguir sin él</button>
        </Card>
      )}

      {contract && step > 0 && step < 5 && (
        <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">📄 Hemos leído {contract.found.length} dato{contract.found.length === 1 ? '' : 's'} del contrato. Están marcados como <strong>del contrato</strong>; corrige lo que haga falta.</p>
      )}

      {step === 1 && (
        <Card className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo de reforma">
              <Select value={f.type} onChange={set('type')}>
                <option value="reforma">Reforma</option><option value="rehabilitacion">Rehabilitación</option><option value="obra_nueva">Reforma nueva</option><option value="otra">Otra</option>
              </Select>
            </Field>
            <Field label="Tu papel en la reforma">
              <Select value={f.role} onChange={set('role')}><option value="jefe_obra">Jefe de reforma</option><option value="director">Dirección facultativa</option></Select>
            </Field>
          </div>
          {f.type !== 'obra_nueva' && (
            <fieldset>
              <legend className="text-sm font-medium">¿Reforma integral o parcial?<Badge k="scope" /></legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(['integral', 'parcial'] as Scope[]).map((s) => (
                  <button key={s} type="button" aria-pressed={f.scope === s} onClick={() => { setF({ ...f, scope: s }); if (s === 'integral') setWorks([...new Set([...works, ...WORK_PACKAGES.filter((w) => w.preselect?.includes('reforma')).map((w) => w.key)])]) }}
                    className={`rounded-2xl p-3 text-left ring-2 transition ${f.scope === s ? 'bg-gable-50 ring-gable-700' : 'bg-white ring-sand-200'}`}>
                    <span className="block font-semibold">{s === 'integral' ? '🏠 Integral' : '🔧 Parcial'}</span>
                    <span className="text-xs text-gable-700">{s === 'integral' ? 'Toda la vivienda' : 'Solo algunas estancias o trabajos'}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            <p className="text-sm font-medium">Trabajos que se van a hacer<Badge k="works" /></p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {available.map((w) => {
                const on = works.includes(w.key)
                return (
                  <button key={w.key} type="button" aria-pressed={on} onClick={() => setWorks(on ? works.filter((k) => k !== w.key) : [...works, w.key])}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm ring-2 transition ${on ? 'bg-gable-50 font-semibold ring-gable-700' : 'bg-white ring-sand-200'}`}>
                    <span aria-hidden>{w.icon}</span><span className="min-w-0 flex-1 leading-tight">{w.label}</span>{on && <span aria-hidden>✓</span>}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-gable-700">Cada trabajo se convierte en una fase con sus hitos. {plan.length} fases · {plan.reduce((a, x) => a + x.tasks.length, 0)} hitos.</p>
          </div>
          <Field label="Nombre de la reforma"><Input required value={f.name} onChange={set('name')} placeholder="Reforma Ríos Rosas 21" /></Field>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label={<>Dirección<Badge k="address" /></>}><Input value={f.address} onChange={set('address')} autoComplete="street-address" /></Field>
            <Field label={<>Ciudad<Badge k="city" /></>}><Input value={f.city} onChange={set('city')} /></Field>
          </div>
          {orgs.length > 1 && (
            <Field label="Empresa"><Select value={f.org} onChange={set('org')}>{orgs.map((o) => <option key={o.org_id} value={o.org_id}>{o.organizations.name}</option>)}</Select></Field>
          )}
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label={<>Precio estimado sin IVA (€)<Badge k="amountBase" /></>}><Input inputMode="decimal" value={f.amount} onChange={set('amount')} placeholder="64.800,00" /></Field>
            <Field label={<>IVA (%)<Badge k="vatPct" /></>}><Input inputMode="decimal" value={f.vat} onChange={set('vat')} /></Field>
          </div>
          {baseNum > 0 && <p className="rounded-xl bg-sand-50 px-4 py-2 text-sm">Total con IVA: <strong className="tabular">{formatEUR(baseNum * (1 + vat / 100))}</strong></p>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={<>Empieza el<Badge k="startDate" /></>}><Input type="date" value={f.start} onChange={set('start')} /></Field>
            <Field label={<>Plazo (semanas)<Badge k="durationWeeks" /></>}><Input inputMode="numeric" value={f.weeks} onChange={set('weeks')} placeholder={plan.length ? String(Math.round(((planEnd ? +new Date(planEnd) : 0) - +new Date(f.start)) / 6048e5)) : ''} /></Field>
            <Field label={<>Termina el<Badge k="endDate" /></>}><Input type="date" min={f.start || undefined} value={f.end} onChange={set('end')} /></Field>
          </div>
          <p className="text-sm text-gable-700">{end ? <>Fin previsto: <strong>{formatDate(end)}</strong>{!f.end && !f.weeks ? ' (calculado con las fases)' : ''}.</> : 'Pon la fecha de inicio para calcular el fin.'}</p>
        </Card>
      )}

      {step === 3 && (
        <Card className="space-y-5">
          <Field label={<>Forma de pago<Badge k="paymentMethod" /></>}>
            <Select value={f.method} onChange={set('method')}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
            </Select>
          </Field>
          <div>
            <p className="text-sm font-medium">Calendario de pagos<Badge k="payments" /></p>
            {!fromContract('payments') && (
              <div className="mt-2 flex flex-wrap gap-2">
                {presets.map((p, k) => (
                  <button key={k} type="button" onClick={() => setPayments(p.rows.map((r) => ({ pct: String(r.pct), concept: r.concept })))}
                    className="rounded-full bg-sand-100 px-3 py-1.5 text-sm font-medium hover:bg-sand-200">{p.label}</button>
                ))}
              </div>
            )}
            <ul className="mt-3 space-y-2">
              {payRows.map((p, i) => (
                <li key={i} className="rounded-xl bg-sand-50 p-2.5 ring-1 ring-sand-200">
                  <div className="flex items-start gap-2">
                    <textarea aria-label="Concepto" rows={1} value={p.concept} onChange={(e) => setPayments(payments.map((x, k) => (k === i ? { ...x, concept: e.target.value } : x)))}
                      className="field-sizing-content min-h-10 min-w-0 flex-1 resize-none rounded-lg border border-sand-200 bg-white px-2.5 py-2 leading-snug" />
                    <button type="button" aria-label="Quitar plazo" className="h-10 w-10 shrink-0 rounded-full hover:bg-sand-200" onClick={() => setPayments(payments.filter((_, k) => k !== i))}>×</button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input aria-label="Porcentaje" inputMode="decimal" value={p.pct} onChange={(e) => setPayments(payments.map((x, k) => (k === i ? { ...x, pct: e.target.value } : x)))}
                      className="min-h-10 w-16 rounded-lg border border-sand-200 bg-white px-2 text-right tabular" />
                    <span className="text-sm">%</span>
                    <p className="min-w-0 flex-1 text-right text-xs text-gable-700">
                      {baseNum > 0 && <><strong className="tabular text-sm text-gable-900">{formatEUR(p.amount * (1 + vat / 100))}</strong> con IVA<br /></>}
                      {p.due ? `vence el ${formatDate(p.due, 'short')}` : 'sin fecha (se pone después)'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex items-center justify-between">
              <button type="button" className="text-sm font-medium underline" onClick={() => setPayments([...payments, { pct: String(Math.max(0, 100 - pctSum)), concept: '' }])}>+ Añadir plazo</button>
              <span className={`text-sm font-semibold tabular ${Math.abs(pctSum - 100) < 0.05 ? 'text-emerald-700' : 'text-clay-600'}`}>Suma: {pctSum.toLocaleString('es-ES')} %{Math.abs(pctSum - 100) < 0.05 ? ' ✓' : ' (debería ser 100 %)'}</span>
            </div>
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card className="space-y-4">
          <p className="text-sm text-gable-700">El propietario no se registra: recibe un enlace y entra directamente a ver su reforma.</p>
          <Field label={<>Nombre<Badge k="ownerName" /></>}><Input value={f.ownerName} onChange={set('ownerName')} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={<>Email<Badge k="ownerEmail" /></>}><Input type="email" value={f.ownerEmail} onChange={set('ownerEmail')} /></Field>
            <Field label={<>Teléfono<Badge k="ownerPhone" /></>}><Input type="tel" value={f.ownerPhone} onChange={set('ownerPhone')} placeholder="600 000 000" /></Field>
          </div>
          <Alert>Al crear la reforma le llega su enlace por email. También tendrás el enlace de la reforma en «Invitar a la reforma» para mandárselo como prefieras.</Alert>
        </Card>
      )}

      {step === 5 && (
        <Card className="space-y-4">
          <dl className="divide-y divide-sand-100 text-sm">
            {[
              ['Reforma', `${f.name || '—'}${f.address ? ` · ${f.address}` : ''}${f.city ? `, ${f.city}` : ''}`],
              ['Tipo', f.type === 'obra_nueva' ? 'Reforma nueva' : `${f.type === 'rehabilitacion' ? 'Rehabilitación' : 'Reforma'} ${f.scope}`],
              ['Plan', `${plan.length} fases · ${plan.reduce((a, x) => a + x.tasks.length, 0)} hitos`],
              ['Fechas', `${formatDate(f.start)} → ${end ? formatDate(end) : '—'}`],
              ['Precio', baseNum > 0 ? `${formatEUR(baseNum)} + ${vat} % IVA = ${formatEUR(baseNum * (1 + vat / 100))}` : 'Sin precio'],
              ['Pagos', baseNum > 0 ? `${payRows.filter((p) => p.pctN > 0).length} plazos por ${f.method}` : 'Se añaden después'],
              ['Propietario', [f.ownerName, f.ownerEmail, f.ownerPhone].filter(Boolean).join(' · ') || '—'],
              ['Contrato', file ? `📄 ${file.name} → Documentos` : 'Sin contrato'],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-3 py-2.5"><dt className="text-gable-700">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          {Math.abs(pctSum - 100) >= 0.05 && baseNum > 0 && <Alert tone="error">Los pagos suman {pctSum.toLocaleString('es-ES')} %. Revísalos antes de crear la reforma.</Alert>}
        </Card>
      )}

      {step > 0 && error && <Alert tone="error">{error}</Alert>}
      {step > 0 && (
        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="secondary" onClick={back} disabled={!!busy}>Atrás</Button>
          {step < 5
            ? <Button type="button" onClick={next}>Siguiente</Button>
            : <Button type="button" size="lg" disabled={!!busy || (baseNum > 0 && Math.abs(pctSum - 100) >= 0.05)} onClick={() => void create()}>{busy ?? 'Crear la reforma'}</Button>}
        </div>
      )}
    </div>
  )
}
