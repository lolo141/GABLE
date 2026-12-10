/**
 * Lector de ficheros FIEBDC-3 (BC3), el formato de intercambio de Presto, Arquímedes, TCQ…
 *
 * Registros que se usan:
 *  ~V  cabecera (juego de caracteres)
 *  ~C  concepto: código, unidad, resumen, precio, tipo. Sufijo ## = raíz, # = capítulo.
 *  ~D  descomposición: hijos de un concepto con factor y rendimiento (cantidad).
 *  ~T  texto largo de un concepto.
 *  ~M  mediciones: cantidad total de una partida dentro de su capítulo.
 *
 * Solo se importa el árbol capítulos → partidas. La descomposición de la partida en
 * mano de obra, materiales y maquinaria se ignora: el precio de la partida es el del ~C.
 */

export interface Bc3Item {
  code: string
  unit: string
  short_description: string
  long_description: string | null
  quantity: number
  unit_price: number
  amount: number
}
export interface Bc3Chapter {
  code: string
  title: string
  chapters: Bc3Chapter[]
  items: Bc3Item[]
  total: number
}
export interface Bc3Budget {
  title: string
  program: string | null
  charset: string
  chapters: Bc3Chapter[]
  total: number
  itemCount: number
  chapterCount: number
  warnings: string[]
}

// ---------------------------------------------------------------------------
// Juegos de caracteres: el estándar admite ANSI (Windows-1252), 850 y 437.
// TextDecoder no trae 850/437, así que se decodifican con su tabla alta.
// ---------------------------------------------------------------------------
const CP850_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ '
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ '

function decodeOem(bytes: Uint8Array, high: string) {
  let out = ''
  for (const b of bytes) out += b < 128 ? String.fromCharCode(b) : high[b - 128]
  return out
}

/** Lee la cabecera ~V para saber el juego de caracteres y decodifica el fichero entero. */
export function decodeBc3(buf: ArrayBuffer): { text: string; charset: string } {
  const bytes = new Uint8Array(buf)
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 2000))
  const v = head.split('~').find((r) => r.startsWith('V|'))
  const cs = (v?.split('|')[5] ?? '').trim().toUpperCase()
  if (cs === '850') return { text: decodeOem(bytes, CP850_HIGH), charset: '850' }
  if (cs === '437') return { text: decodeOem(bytes, CP437_HIGH), charset: '437' }
  // Algunos programas modernos guardan en UTF-8 aunque digan ANSI: si es UTF-8 válido, se usa.
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), charset: cs === 'UTF-8' ? 'UTF-8' : 'UTF-8 (detectado)' } } catch { /* no es UTF-8 */ }
  return { text: new TextDecoder('windows-1252').decode(bytes), charset: cs || 'ANSI' }
}

const num = (s: string | undefined) => {
  if (!s) return 0
  const n = Number(s.trim().replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d
const clean = (code: string) => code.trim().replace(/#+$/, '')

interface Concept { code: string; unit: string; summary: string; price: number; type: string; level: 'root' | 'chapter' | 'item' }
interface Child { code: string; factor: number; qty: number }

export function parseBC3(text: string, charset = 'ANSI'): Bc3Budget {
  const concepts = new Map<string, Concept>()
  const decomp = new Map<string, Child[]>()
  const texts = new Map<string, string>()
  const measures = new Map<string, number>() // "padre\hijo" → cantidad total
  const warnings: string[] = []
  let program: string | null = null
  let rootCode: string | null = null

  // Los registros empiezan por ~ al inicio de línea (o tras otro registro); los saltos de línea dentro de un registro se conservan en ~T.
  const records = text.replace(/\r\n?/g, '\n').split(/\n?~/).map((r) => r.replace(/\n+$/, '')).filter(Boolean)
  for (const rec of records) {
    const f = rec.split('|')
    const type = f[0].trim().toUpperCase()
    if (type === 'V') program = (f[3] ?? '').split('\\')[0].trim() || null
    else if (type === 'C') {
      const rawCodes = (f[1] ?? '').split('\\').filter(Boolean)
      const raw = rawCodes[0] ?? ''
      const code = clean(raw)
      if (!code) continue
      const level = raw.trim().endsWith('##') ? 'root' : raw.trim().endsWith('#') ? 'chapter' : 'item'
      if (level === 'root') rootCode = code
      const c: Concept = { code, unit: (f[2] ?? '').trim(), summary: (f[3] ?? '').trim(), price: num((f[4] ?? '').split('\\')[0]), type: (f[6] ?? '').trim(), level }
      for (const alias of rawCodes) concepts.set(clean(alias), c)
    } else if (type === 'D') {
      const parent = clean(f[1] ?? '')
      const parts = (f[2] ?? '').split('\\')
      const kids: Child[] = []
      for (let i = 0; i + 2 < parts.length + 1; i += 3) {
        const code = clean(parts[i] ?? '')
        if (!code) continue
        kids.push({ code, factor: parts[i + 1]?.trim() ? num(parts[i + 1]) : 1, qty: parts[i + 2]?.trim() ? num(parts[i + 2]) : 1 })
      }
      decomp.set(parent, kids)
    } else if (type === 'T') {
      texts.set(clean(f[1] ?? ''), (f.slice(2).join('|')).replace(/\|$/, '').trim())
    } else if (type === 'M') {
      const [p, h] = (f[1] ?? '').split('\\')
      if (h !== undefined) measures.set(`${clean(p)}\\${clean(h)}`, num(f[3]))
    }
  }

  if (!rootCode) {
    // Sin raíz marcada: la raíz es el concepto que no es hijo de nadie y tiene descomposición.
    const children = new Set([...decomp.values()].flat().map((k) => k.code))
    rootCode = [...decomp.keys()].find((k) => !children.has(k)) ?? null
    if (!rootCode) throw new Error('El fichero no parece un BC3: no tiene registros ~C ni ~D.')
    warnings.push('El fichero no marca la raíz con ##; se ha deducido.')
  }

  let itemCount = 0, chapterCount = 0
  const seen = new Set<string>()
  const isChapter = (code: string) => {
    const c = concepts.get(code)
    if (c) return c.level !== 'item'
    return false
  }

  function buildChapter(code: string, depth: number): Bc3Chapter {
    const c = concepts.get(code)
    const ch: Bc3Chapter = { code, title: c?.summary || code, chapters: [], items: [], total: 0 }
    if (seen.has(code) || depth > 12) { warnings.push(`Capítulo ${code} repetido o con ciclo; se omite.`); return ch }
    seen.add(code)
    chapterCount++
    for (const k of decomp.get(code) ?? []) {
      const kc = concepts.get(k.code)
      if (!kc) { warnings.push(`El concepto ${k.code} no está definido (~C); se omite.`); continue }
      if (isChapter(k.code) || (kc.level === 'item' && (decomp.get(k.code) ?? []).some((g) => isChapter(g.code)))) {
        const sub = buildChapter(k.code, depth + 1)
        ch.chapters.push(sub); ch.total += sub.total
      } else {
        const m = measures.get(`${code}\\${k.code}`)
        const quantity = round(m !== undefined && m !== 0 ? m : k.qty * k.factor, 3)
        const unit_price = round(kc.price, 4)
        const amount = round(quantity * unit_price, 2)
        ch.items.push({ code: k.code, unit: kc.unit, short_description: kc.summary || k.code, long_description: texts.get(k.code) || null, quantity, unit_price, amount })
        ch.total += amount; itemCount++
      }
    }
    ch.total = round(ch.total, 2)
    return ch
  }

  const root = buildChapter(rootCode, 0)
  chapterCount-- // la raíz no cuenta como capítulo
  if (root.items.length) {
    // Partidas colgando directamente de la raíz: se agrupan en un capítulo propio.
    root.chapters.push({ code: 'SC', title: 'Sin capítulo', chapters: [], items: root.items, total: round(root.items.reduce((a, i) => a + i.amount, 0), 2) })
    chapterCount++
  }
  const declared = concepts.get(rootCode)?.price ?? 0
  if (declared && Math.abs(declared - root.total) > 1) {
    warnings.push(`El total declarado en el fichero (${declared.toFixed(2)}) no coincide con la suma de partidas (${root.total.toFixed(2)}).`)
  }
  return { title: concepts.get(rootCode)?.summary || 'Presupuesto', program, charset, chapters: root.chapters, total: root.total, itemCount, chapterCount, warnings }
}

// ---------------------------------------------------------------------------
// Árbol neutro (lo que recibe import_budget) y exportaciones.
// ---------------------------------------------------------------------------
export interface TreeItem { code: string; unit: string; short_description: string; long_description?: string | null; quantity: number; unit_price: number }
export interface TreeChapter { code: string; title: string; items: TreeItem[]; chapters: TreeChapter[] }
export type BudgetTree = TreeChapter[]

/** Del resultado del lector al árbol que se envía a la base de datos. */
export function toTree(b: Bc3Budget): BudgetTree {
  const conv = (c: Bc3Chapter): TreeChapter => ({
    code: c.code, title: c.title, chapters: c.chapters.map(conv),
    items: c.items.map(({ code, unit, short_description, long_description, quantity, unit_price }) => ({ code, unit, short_description, long_description, quantity, unit_price })),
  })
  return b.chapters.map(conv)
}

const bc3Num = (n: number, d: number) => String(round(n, d))
const bc3Txt = (s: string) => s.replace(/[|~\\]/g, ' ').replace(/\s+/g, ' ').trim()

/** Genera un BC3 (FIEBDC-3, UTF-8) con capítulos y partidas, para abrirlo en Presto o Arquímedes. */
export function toBC3(title: string, tree: BudgetTree, rootCode = 'GABLE'): string {
  const lines: string[] = []
  const today = new Date()
  const fecha = `${String(today.getDate()).padStart(2, '0')}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getFullYear()).slice(-2)}`
  lines.push(`~V|GABLE|FIEBDC-3/2020\\${fecha}|Gable||UTF-8|${bc3Txt(title)}|`)
  lines.push('~K|\\2\\2\\3\\2\\2\\2\\2\\EUR\\|')
  const total = (c: TreeChapter): number => c.items.reduce((a, i) => a + round(i.quantity * i.unit_price, 2), 0) + c.chapters.reduce((a, s) => a + total(s), 0)
  const root = tree.reduce((a, c) => a + total(c), 0)
  lines.push(`~C|${rootCode}##||${bc3Txt(title)}|${bc3Num(root, 2)}|${fecha}|0|`)
  lines.push(`~D|${rootCode}##|${tree.map((c) => `${c.code}#\\1\\1\\`).join('')}|`)
  const walk = (c: TreeChapter) => {
    lines.push(`~C|${c.code}#||${bc3Txt(c.title)}|${bc3Num(total(c), 2)}|${fecha}|0|`)
    const kids = [...c.chapters.map((s) => `${s.code}#\\1\\1\\`), ...c.items.map((i) => `${i.code}\\1\\${bc3Num(i.quantity, 3)}\\`)]
    lines.push(`~D|${c.code}#|${kids.join('')}|`)
    for (const i of c.items) {
      lines.push(`~C|${i.code}|${bc3Txt(i.unit)}|${bc3Txt(i.short_description)}|${bc3Num(i.unit_price, 4)}|${fecha}|0|`)
      if (i.long_description) lines.push(`~T|${i.code}|${i.long_description.replace(/[|~]/g, ' ')}|`)
      lines.push(`~M|${c.code}#\\${i.code}||${bc3Num(i.quantity, 3)}||`)
    }
    c.chapters.forEach(walk)
  }
  tree.forEach(walk)
  return lines.join('\r\n') + '\r\n'
}

/** CSV con punto y coma y BOM: Excel en español lo abre directamente con acentos y decimales. */
export function toCSV(tree: BudgetTree, vatPct?: number): string {
  const n = (x: number, d = 2) => x.toFixed(d).replace('.', ',')
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`
  const rows = [['Código', 'Tipo', 'Unidad', 'Descripción', 'Cantidad', 'Precio', 'Importe'].join(';')]
  let grand = 0
  const walk = (c: TreeChapter, depth: number): number => {
    const at = rows.length
    rows.push('')
    let sum = 0
    for (const i of c.items) {
      const a = round(i.quantity * i.unit_price, 2); sum += a
      rows.push([q(i.code), 'Partida', q(i.unit), q(i.short_description), n(i.quantity, 3), n(i.unit_price, 4), n(a)].join(';'))
    }
    for (const s of c.chapters) sum += walk(s, depth + 1)
    rows[at] = [q(c.code), depth ? 'Subcapítulo' : 'Capítulo', '', q(c.title.toUpperCase()), '', '', n(sum)].join(';')
    return sum
  }
  for (const c of tree) grand += walk(c, 0)
  rows.push(['', '', '', q('TOTAL PRESUPUESTO DE EJECUCIÓN'), '', '', n(grand)].join(';'))
  if (vatPct != null) {
    rows.push(['', '', '', q(`IVA ${vatPct} %`), '', '', n(round(grand * vatPct / 100, 2))].join(';'))
    rows.push(['', '', '', q('TOTAL CON IVA'), '', '', n(round(grand * (1 + vatPct / 100), 2))].join(';'))
  }
  return '﻿' + rows.join('\r\n') + '\r\n'
}

export function downloadText(name: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
