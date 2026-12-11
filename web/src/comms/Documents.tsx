import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Lightbox } from '../components/MediaImage'
import { Alert, Badge, Button, Field, Input, Select, Spinner } from '../components/ui'
import { formatDate } from '../lib/format'
import { mediaUrl, uploadMedia } from '../lib/media'
import { supabase } from '../lib/supabase'
import type { DocumentCategory, DocumentVersion, ProjectDocument } from '../lib/types'
import { useDocuments } from './data'
import { PlanViewer, useDocCommentCounts } from './PlanViewer'

export const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  plano: 'Planos', plan_obra: 'Plan de reforma', licencia: 'Licencias y permisos', contrato: 'Contrato', memoria: 'Memoria y calidades', otro: 'Otros',
}
const ORDER: DocumentCategory[] = ['plano', 'plan_obra', 'memoria', 'licencia', 'contrato', 'otro']
const size = (b: number | null) => (b == null ? '' : b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Planos y documentos de la reforma, con versiones. El cliente solo ve los visibles y su última versión. */
export function DocumentsPanel({ projectId, canEdit, clientOnly = false }: { projectId: string; canEdit: boolean; clientOnly?: boolean }) {
  const { docs, reload } = useDocuments(projectId, clientOnly)
  const [uploading, setUploading] = useState<{ doc: ProjectDocument | null } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const { counts } = useDocCommentCounts(projectId)

  async function view(v: DocumentVersion) {
    const url = await mediaUrl(v.storage_path)
    if (!url) return
    if ((v.mime_type ?? '').startsWith('image/')) setLightbox(url)
    else window.open(url, '_blank', 'noopener')
  }
  async function toggle(d: ProjectDocument) {
    await supabase.from('documents').update({ client_visible: !d.client_visible }).eq('id', d.id)
    await reload()
  }

  if (!docs) return <Spinner />
  const groups = ORDER.map((c) => [c, docs.filter((d) => d.category === c)] as const).filter(([, l]) => l.length)

  return (
    <div>
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gable-700">Sube planos, el plan de reforma por fases, licencias… Cada nueva subida guarda una versión y cada plano tiene su conversación.</p>
          <Button onClick={() => setUploading({ doc: null })}>+ Subir documento</Button>
        </div>
      )}
      {groups.length === 0 && (
        <p className="mt-4 rounded-xl bg-white p-6 text-center text-gable-700 ring-1 ring-sand-200">
          {clientOnly ? 'Cuando el equipo comparta planos o documentos contigo, los verás aquí.' : 'Todavía no hay documentos.'}
        </p>
      )}
      <div className="mt-4 space-y-6">
        {groups.map(([cat, list]) => (
          <section key={cat}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gable-700/70">{CATEGORY_LABEL[cat]}</h3>
            <ul className="mt-2 divide-y divide-sand-200 rounded-xl bg-white ring-1 ring-sand-200">
              {list.map((d) => {
                const versions = d.document_versions ?? []
                const current = versions.find((v) => v.id === d.current_version_id) ?? versions[0]
                return (
                  <li key={d.id} className="p-3 sm:p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gable-50 text-xl">{cat === 'plano' ? '📐' : cat === 'plan_obra' ? '🗓️' : '📄'}</span>
                      <button className="min-w-0 flex-1 text-left" onClick={() => setViewing(d.id)} disabled={!current}>
                        <p className="truncate font-semibold">{d.title}</p>
                        <p className="truncate text-sm text-gable-700">
                          {current ? <>v{current.version_no} · {formatDate(current.created_at.slice(0, 10), 'short')}{current.size_bytes ? ` · ${size(current.size_bytes)}` : ''}</> : 'Sin fichero'}
                          {current?.notes && ` · ${current.notes}`}
                        </p>
                      </button>
                      {canEdit && !clientOnly && (d.client_visible ? <Badge tone="green">Visible cliente</Badge> : <Badge tone="gray">Interno</Badge>)}
                      {current && <Button variant="secondary" onClick={() => setViewing(d.id)}>{counts[d.id] ? `💬 ${counts[d.id]}` : '💬'} <span className="max-sm:hidden">Ver y comentar</span></Button>}
                    </div>
                    {canEdit && !clientOnly && (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-15 text-sm">
                        <button className="text-gable-800 underline" onClick={() => setUploading({ doc: d })}>Subir nueva versión</button>
                        <button className="text-gable-800 underline" onClick={() => void toggle(d)}>{d.client_visible ? 'Ocultar al cliente' : 'Compartir con el cliente'}</button>
                        {versions.length > 1 && <button className="text-gable-800 underline" onClick={() => setOpen(open === d.id ? null : d.id)}>{open === d.id ? 'Ocultar versiones' : `Versiones (${versions.length})`}</button>}
                      </div>
                    )}
                    {open === d.id && (
                      <ul className="mt-2 space-y-1 pl-15 text-sm">
                        {versions.map((v) => (
                          <li key={v.id} className="flex items-center gap-2">
                            <button className="underline" onClick={() => void view(v)}>v{v.version_no}</button>
                            <span className="text-gable-700">{formatDate(v.created_at.slice(0, 10), 'short')} · {v.file_name}{v.notes ? ` · ${v.notes}` : ''}</span>
                            {v.id === d.current_version_id && <Badge>Actual</Badge>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      {uploading && <UploadDialog projectId={projectId} doc={uploading.doc} onClose={() => setUploading(null)} onDone={async () => { setUploading(null); await reload() }} />}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
      {viewing && docs.find((d) => d.id === viewing) && <PlanViewer doc={docs.find((d) => d.id === viewing)!} onClose={() => setViewing(null)} />}
    </div>
  )
}

function UploadDialog({ projectId, doc, onClose, onDone }: { projectId: string; doc: ProjectDocument | null; onClose: () => void; onDone: () => void }) {
  const me = useAuth().session?.user.id
  const [f, setF] = useState({ title: doc?.title ?? '', category: (doc?.category ?? 'plano') as DocumentCategory, visible: doc?.client_visible ?? true, notes: '' })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!file) return setError('Elige un fichero (PDF o imagen).')
    setBusy(true); setError(null)
    try {
      let docId = doc?.id
      if (!docId) {
        docId = crypto.randomUUID()
        const { error } = await supabase.from('documents').insert({ id: docId, project_id: projectId, title: f.title.trim() || file.name, category: f.category, client_visible: f.visible, created_by: me })
        if (error) throw new Error(error.message)
      }
      // Los planos no se comprimen: se necesita la resolución original.
      const up = await uploadMedia(projectId, `docs/${docId}`, file, { compress: false })
      const next = Math.max(0, ...(doc?.document_versions ?? []).map((v) => v.version_no)) + 1
      const { error } = await supabase.from('document_versions').insert({
        document_id: docId, project_id: projectId, version_no: next, storage_path: up.path, file_name: file.name,
        mime_type: up.mime, size_bytes: up.size, notes: f.notes.trim() || null, uploaded_by: me,
      })
      if (error) throw new Error(error.message)
      onDone()
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 sm:rounded-2xl">
        <h3 className="text-lg font-semibold">{doc ? `Nueva versión de «${doc.title}»` : 'Subir documento'}</h3>
        {!doc && (
          <>
            <Field label="Título"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Planta reformada" /></Field>
            <Field label="Tipo">
              <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as DocumentCategory })}>
                {ORDER.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </Select>
            </Field>
          </>
        )}
        <Field label="Fichero" hint="PDF, JPG o PNG, hasta 50 MB."><input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
        <Field label="Nota de la versión (opcional)"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Cambia la posición de la isla de cocina" /></Field>
        {!doc && (
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-gable-800" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} />Visible para el cliente</label>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Subiendo…' : 'Subir'}</Button>
        </div>
      </form>
    </div>
  )
}
