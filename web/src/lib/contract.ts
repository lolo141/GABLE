// Lectura del contrato de obra firmado: se extrae el texto del PDF en el navegador (pdf.js)
// y se buscan los datos que sirven para configurar la obra. Son reglas sencillas pensadas para
// contratos de reforma en español; todo lo que se lee se puede corregir en la entrevista.
import { WORK_PACKAGES } from './workTemplates'

export interface ContractPayment { pct: number; concept: string }
export interface ContractData {
  ownerName: string | null
  ownerEmail: string | null
  ownerPhone: string | null
  ownerDni: string | null
  address: string | null
  city: string | null
  scope: 'integral' | 'parcial' | null
  works: string[]
  amountBase: number | null      // sin IVA
  vatPct: number | null
  startDate: string | null       // AAAA-MM-DD
  endDate: string | null
  durationWeeks: number | null
  payments: ContractPayment[]
  paymentMethod: string | null
  signedDate: string | null
  found: string[]                // qué campos se han leído (para marcarlos en la entrevista)
}

/** Extrae el texto de un PDF. pdf.js se carga solo cuando hace falta. */
export async function pdfToText(file: Blob): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages: string[] = []
  for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let line = ''; let lastY: number | null = null; const lines: string[] = []
    for (const it of content.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = it.transform[5]
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = '' }
      line += (line && !line.endsWith(' ') && !it.str.startsWith(' ') ? ' ' : '') + it.str
      lastY = y
      if (it.hasEOL) { lines.push(line); line = ''; lastY = null }
    }
    if (line) lines.push(line)
    pages.push(lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'))
  }
  return pages.join('\n\n')
}

const MONTHS: Record<string, number> = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 }
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null)
const eur = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'))

function findDate(s: string): string | null {
  let m = s.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+(?:de|del)\s+(\d{4})/i)
  if (m && MONTHS[m[2].toLowerCase()]) return iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1])
  m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)
  if (m) return iso(+m[3], +m[2], +m[1])
  return null
}
const near = (text: string, re: RegExp, span = 220) => {
  const m = re.exec(text)
  return m ? text.slice(m.index, m.index + span) : null
}

// Palabras del contrato → trabajos del asistente de plan.
const WORK_WORDS: Record<string, RegExp> = {
  demoliciones: /demolici|desescombr|picado/i,
  instalaciones: /fontaner|electricidad|instalaci[oó]n el[eé]ctrica|cableado|cuadro el[eé]ctrico/i,
  clima: /climatizaci|aire acondicionado|calefacci|aerotermia|suelo radiante|caldera/i,
  tabiqueria: /tabiquer|tabique|pladur|placa de yeso|falso techo|falsos techos/i,
  banos: /\bba[ñn]os?\b|alicatado del ba|plato de ducha|sanitarios/i,
  cocina: /\bcocina\b|encimera|muebles de cocina/i,
  suelos: /\bsuelos?\b|pavimento|tarima|parquet|solado/i,
  ventanas: /ventana|carpinter[ií]a exterior|aluminio|pvc/i,
  carpinteria: /puertas? de paso|carpinter[ií]a interior|armarios?/i,
  pintura: /pintura|pintado/i,
  cubierta: /cubierta|tejado/i,
  fachada: /fachada|cerramiento/i,
  estructura: /estructura|forjado|refuerzo estructural/i,
  entrega: /limpieza final|entrega de llaves/i,
}

export function parseContract(raw: string): ContractData {
  const text = raw.replace(/ /g, ' ')
  const flat = text.replace(/\s+/g, ' ')
  const found: string[] = []
  const d: ContractData = {
    ownerName: null, ownerEmail: null, ownerPhone: null, ownerDni: null, address: null, city: null, scope: null, works: [],
    amountBase: null, vatPct: null, startDate: null, endDate: null, durationWeeks: null, payments: [], paymentMethod: null, signedDate: null, found,
  }

  // Propietario: el nombre que precede a «(en adelante) el propietario / promotor / cliente».
  const owner = flat.match(/(?:D\.|Dña\.|D\.ª|Don|Doña)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,4})(?:(?!De una parte|De otra parte)[^;]){0,260}?(?:en adelante|denominad[oa])[^.]{0,30}?(?:PROPIETARI|PROMOTOR|CLIENTE|propietari|promotor|cliente)/)
  if (owner) { d.ownerName = owner[1].trim(); found.push('ownerName') }
  const ownerBlock = owner ? flat.slice(Math.max(0, (owner.index ?? 0)), (owner.index ?? 0) + 400) : flat
  const dni = ownerBlock.match(/\b(\d{8}[A-Z]|[XYZ]\d{7}[A-Z])\b/)
  if (dni) { d.ownerDni = dni[1]; found.push('ownerDni') }
  const email = (ownerBlock.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) ?? flat.match(/[\w.+-]+@[\w-]+\.[\w.-]+/))
  if (email) { d.ownerEmail = email[0].replace(/[.,;]$/, ''); found.push('ownerEmail') }
  const phone = ownerBlock.match(/(?:\+34\s?)?([6789]\d{2})[\s.]?(\d{3})[\s.]?(\d{3})/)
  if (phone) { d.ownerPhone = `${phone[1]} ${phone[2]} ${phone[3]}`; found.push('ownerPhone') }

  // Dirección de la obra.
  const addr = flat.match(/(?:vivienda|inmueble|local|obra|piso)\s+(?:sit[oa]|situad[oa]|ubicad[oa])\s+en\s+(?:la\s+)?((?:calle|c\/|avenida|avda\.?|paseo|plaza|camino|ronda)[^,]+,\s*[^,]+?)(?:,\s*(?:\d{5}\s+)?([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]+){0,3}))?(?=[,.(])/i)
  if (addr) {
    d.address = addr[1].trim(); found.push('address')
    if (addr[2]) { d.city = addr[2].trim(); found.push('city') }
  }

  // Alcance.
  if (/reforma\s+integral/i.test(flat)) d.scope = 'integral'
  else if (/reforma\s+parcial|reforma\s+de(?:l)?\s+(?:ba[ñn]o|cocina)/i.test(flat)) d.scope = 'parcial'
  if (d.scope) found.push('scope')
  const objeto = near(flat, /(?:OBJETO|objeto del contrato|trabajos a realizar|alcance de los trabajos)/i, 1500) ?? flat
  d.works = Object.entries(WORK_WORDS).filter(([, re]) => re.test(objeto)).map(([k]) => k)
    .filter((k) => WORK_PACKAGES.some((w) => w.key === k))
  if (d.works.length) found.push('works')

  // Precio e IVA.
  const vat = flat.match(/IVA[^0-9%]{0,25}(\d{1,2})\s*%/i) ?? flat.match(/(\d{1,2})\s*%\s*(?:de\s+)?IVA/i)
  if (vat) { d.vatPct = Number(vat[1]); found.push('vatPct') }
  const priceZone = near(flat, /(?:PRECIO|precio total|importe total|precio del contrato|presupuesto total|asciende a)/i, 400) ?? flat
  const amounts = [...priceZone.matchAll(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{2})\s*(?:€|euros|EUR)/gi)]
  if (amounts.length) {
    const first = amounts[0]
    const after = priceZone.slice(first.index ?? 0, (first.index ?? 0) + 140)
    const value = eur(first[1])
    const withVat = /IVA\s+incluido|incluido\s+(?:el\s+)?IVA|IVA\s+inclu/i.test(after)
    d.amountBase = withVat && d.vatPct ? Math.round((value / (1 + d.vatPct / 100)) * 100) / 100 : value
    found.push('amountBase')
  }

  // Plazos de pago: «20 % a la firma…», «30 % al terminar las instalaciones…».
  let payZone = near(flat, /(?:FORMA DE PAGO|forma de pago|condiciones de pago|calendario de pagos|PAGOS)/i, 1400)
  if (payZone) {
    // Corta en la siguiente cláusula (SEXTA., QUINTA. GARANTÍA…) para no mezclar la retención con los pagos.
    const cut = payZone.slice(20).search(/\b(?:PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA|S[ÉE]PTIMA|OCTAVA|NOVENA|D[ÉE]CIMA)\b|\b\d{1,2}\.\s+[A-ZÁÉÍÓÚ]{4,}/)
    if (cut > 0) payZone = payZone.slice(0, cut + 20)
    const seen = new Set<string>()
    for (const m of payZone.matchAll(/(\d{1,3})\s*%\s*(?:del\s+(?:precio|importe|total)\s*)?([^;.\n%]{4,110})/gi)) {
      const pct = Number(m[1]); if (!pct || pct > 100) continue
      if (/retenci|garant[ií]a/i.test(payZone.slice(Math.max(0, (m.index ?? 0) - 40), m.index))) continue
      let concept = m[2].replace(/^[\s,:–-]+/, '').trim()
      concept = concept.charAt(0).toUpperCase() + concept.slice(1)
      if (/IVA/i.test(concept) && pct <= 21 && d.vatPct === pct) continue
      const key = `${pct}-${concept.slice(0, 20)}`
      if (seen.has(key)) continue
      seen.add(key); d.payments.push({ pct, concept })
    }
    const total = d.payments.reduce((a, p) => a + p.pct, 0)
    if (total < 95 || total > 105) d.payments = d.payments.filter((p) => p.pct !== 5 || !/retenci|garant/i.test(p.concept))
    if (d.payments.length) found.push('payments')
    const method = payZone.match(/transferencia|domiciliaci[oó]n|financiaci[oó]n|tal[oó]n|cheque|efectivo|bizum/i)
    if (method) { d.paymentMethod = method[0].toLowerCase().replace('domiciliacion', 'domiciliación').replace('financiacion', 'financiación'); found.push('paymentMethod') }
  }

  // Fechas y plazo de ejecución.
  const startZone = near(flat, /(?:fecha de inicio|inicio de (?:las\s+)?obras?|comenzar[aá]n?|se iniciar[aá]n?)/i, 160)
  if (startZone) { d.startDate = findDate(startZone); if (d.startDate) found.push('startDate') }
  const endZone = near(flat, /(?:fecha (?:de|prevista de) (?:finalizaci[oó]n|terminaci[oó]n|entrega)|finalizar[aá]n?\s+(?:el|antes))/i, 160)
  if (endZone) { d.endDate = findDate(endZone); if (d.endDate) found.push('endDate') }
  const dur = flat.match(/plazo de ejecuci[oó]n[^.]{0,80}?(\d{1,3})\s*(semanas|meses|d[ií]as)/i)
  if (dur) {
    const n = Number(dur[1]); const u = dur[2].toLowerCase()
    d.durationWeeks = u.startsWith('sem') ? n : u.startsWith('mes') ? Math.round(n * 4.33) : Math.ceil(n / 7)
    found.push('durationWeeks')
  }
  const signed = flat.match(/(?:En\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+,?\s+a\s+)(\d{1,2}\s+de\s+[a-záéíóú]+\s+de\s+\d{4})/)
  if (signed) d.signedDate = findDate(signed[1])
  return d
}
