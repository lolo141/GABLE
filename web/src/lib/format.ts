// Formato español: 1.234,56 €. Los importes llegan de Postgres como numeric (string) y
// solo se convierten a número para mostrarlos; nunca se calcula dinero en el navegador.
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
const pct = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const longDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function formatEUR(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  return eur.format(typeof value === 'string' ? Number(value) : value)
}

export function formatPct(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  return `${pct.format(typeof value === 'string' ? Number(value) : value)} %`
}

function parseDate(d: string): Date {
  // Fechas 'YYYY-MM-DD' de Postgres: se interpretan en local para no restar un día.
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day)
}

export function formatDate(d: string | null | undefined, style: 'long' | 'short' = 'long'): string {
  if (!d) return '—'
  return (style === 'long' ? longDate : shortDate).format(parseDate(d))
}

/** Convierte "82.450,00" o "82450.5" en "82450.50" para enviarlo a Postgres como numeric. */
export function parseEURInput(input: string): string | null {
  const cleaned = input.replace(/[€\s]/g, '')
  if (!cleaned) return null
  // "64.000" en España son sesenta y cuatro mil: puntos de miles sin coma decimal.
  const thousands = /^\d{1,3}(\.\d{3})+$/.test(cleaned)
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : thousands ? cleaned.replace(/\./g, '') : cleaned
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const [int, dec = ''] = normalized.split('.')
  return `${int}.${dec.padEnd(2, '0')}`
}
