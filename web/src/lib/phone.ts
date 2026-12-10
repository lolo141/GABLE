/** Normaliza un móvil a E.164. Sin prefijo se asume España (+34). Devuelve null si no es válido. */
export function toE164(input: string): string | null {
  const raw = input.replace(/[\s().-]/g, '')
  if (!raw) return null
  let n = raw.startsWith('00') ? `+${raw.slice(2)}` : raw
  if (!n.startsWith('+')) n = `+34${n}`
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null
}
