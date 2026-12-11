import { supabase } from './supabase'

const BUCKET = 'project-media'
const urlCache = new Map<string, { url: string; exp: number }>()

/** Reduce la foto en el navegador (máx. 1600 px, JPEG 0,8) antes de subirla: ahorra datos en reforma. */
export async function compressImage(file: File, max = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8))
  return blob ?? file
}

function safeName(name: string) {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').slice(-80)
}

/** Sube un fichero a `{projectId}/{folder}/...` y devuelve la ruta guardada en la fila. */
export async function uploadMedia(projectId: string, folder: string, file: File, opts: { compress?: boolean } = {}) {
  const body = opts.compress === false ? file : await compressImage(file)
  const ext = body.type === 'image/jpeg' && !/\.jpe?g$/i.test(file.name) ? '.jpg' : ''
  const path = `${projectId}/${folder}/${crypto.randomUUID()}-${safeName(file.name)}${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: body.type || file.type, upsert: false })
  if (error) throw new Error(error.message)
  return { path, size: body.size, mime: body.type || file.type }
}

/** URL firmada (1 h) para mostrar un fichero privado; se cachea en memoria. */
export async function mediaUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path)
  if (hit && hit.exp > Date.now()) return hit.url
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
  if (!data?.signedUrl) return null
  urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 })
  return data.signedUrl
}

/** Sube un adjunto: las fotos se comprimen y van como foto; el resto (PDF, planos) como archivo. */
export async function uploadAttachment(projectId: string, folder: string, file: File) {
  if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
    const { path } = await uploadMedia(projectId, folder, file)
    return { photo_path: path }
  }
  const up = await uploadMedia(projectId, folder, file, { compress: false })
  return { file_path: up.path, file_name: file.name, file_mime: up.mime || file.type, file_size: up.size }
}

/** Prepara una subida con la ruta fijada de antemano (para guardarla en la fila antes de subir). */
export async function prepareUpload(projectId: string, folder: string, file: File) {
  const body = await compressImage(file)
  const ext = body.type === 'image/jpeg' && !/\.jpe?g$/i.test(file.name) ? '.jpg' : ''
  return { path: `${projectId}/${folder}/${crypto.randomUUID()}-${safeName(file.name)}${ext}`, body, mime: body.type || file.type }
}
export async function uploadPrepared(p: { path: string; body: Blob; mime: string }) {
  const { error } = await supabase.storage.from(BUCKET).upload(p.path, p.body, { contentType: p.mime, upsert: false })
  if (error) throw new Error(error.message)
}
