// Ilustraciones SVG para la demo (sustituyen a fotos y planos reales; no requieren red).
const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
const wrap = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Helvetica, Arial, sans-serif">${body}</svg>`

function tilePattern(id: string, bg: string, line: string, size: number, extra = '') {
  return `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><rect width="${size}" height="${size}" fill="${bg}"/>${extra}<path d="M0 0H${size}V${size}" fill="none" stroke="${line}" stroke-width="2"/></pattern>`
}

export const tilesOptions = url(wrap(900, 600, `
<defs>
${tilePattern('a', '#C8754A', '#F4E9DF', 60, '<rect x="6" y="6" width="48" height="48" fill="#BF6A3F" opacity=".5"/>')}
${tilePattern('b', '#F3F1EA', '#D9D3C6', 40, '<rect x="4" y="4" width="32" height="32" fill="#fff" opacity=".6"/>')}
${tilePattern('c', '#5D7F6E', '#E3E8E3', 30, '<rect x="3" y="3" width="24" height="12" fill="#6C8E7C"/>')}
</defs>
<rect width="900" height="600" fill="#E9E4DA"/>
<g><rect x="40" y="60" width="250" height="420" rx="10" fill="url(#a)"/><rect x="325" y="60" width="250" height="420" rx="10" fill="url(#b)"/><rect x="610" y="60" width="250" height="420" rx="10" fill="url(#c)"/></g>
<g font-size="30" font-weight="700" fill="#1F3A36" text-anchor="middle"><text x="165" y="530">A · Barro 20×20</text><text x="450" y="530">B · Zellige blanco</text><text x="735" y="530">C · Verde 7,5×15</text></g>
<text x="450" y="585" font-size="20" text-anchor="middle" fill="#2B4F49">Muestras del showroom · baño principal</text>`))

export const bathRender = url(wrap(900, 600, `
<defs>${tilePattern('z', '#F3F1EA', '#DCD6CA', 36)}</defs>
<rect width="900" height="600" fill="url(#z)"/>
<rect y="430" width="900" height="170" fill="#B9B2A5"/>
<rect x="120" y="300" width="330" height="140" rx="6" fill="#B58A5A"/><rect x="140" y="320" width="140" height="100" rx="4" fill="#A77B4C"/><rect x="290" y="320" width="140" height="100" rx="4" fill="#A77B4C"/>
<rect x="110" y="280" width="350" height="24" rx="4" fill="#fff"/><ellipse cx="285" cy="288" rx="70" ry="10" fill="#E9E6E0"/>
<rect x="190" y="90" width="190" height="170" rx="90" fill="#DCE6E8" stroke="#9E9C96" stroke-width="6"/>
<rect x="560" y="150" width="240" height="290" fill="#E6EEF0" opacity=".7" stroke="#C9C6BF" stroke-width="4"/><circle cx="680" cy="190" r="18" fill="#9E9C96"/>
<text x="450" y="575" font-size="24" text-anchor="middle" fill="#1F3A36">Propuesta: zellige blanco + mueble de roble</text>`))

export const paintSwatches = url(wrap(900, 600, `
<rect width="900" height="600" fill="#F7F5F0"/>
<rect x="40" y="40" width="260" height="460" rx="12" fill="#E8E1D3"/><rect x="320" y="40" width="260" height="460" rx="12" fill="#D9D4C7"/><rect x="600" y="40" width="260" height="460" rx="12" fill="#C9C2B0"/>
<g font-size="26" font-weight="700" fill="#1F3A36" text-anchor="middle"><text x="170" y="545">Blanco roto</text><text x="450" y="545">Gris piedra</text><text x="730" y="545">Arena</text></g>
<text x="450" y="585" font-size="20" text-anchor="middle" fill="#2B4F49">Pruebas de color en la pared del salón</text>`))

export const brokenPipe = url(wrap(900, 600, `
<defs>${tilePattern('w', '#D8D2C6', '#C9C1B2', 50)}</defs>
<rect width="900" height="600" fill="url(#w)"/>
<rect x="380" y="0" width="90" height="600" fill="#5B5550"/><rect x="380" y="0" width="22" height="600" fill="#77706A"/>
<rect x="370" y="180" width="110" height="26" fill="#4A4541"/><rect x="370" y="420" width="110" height="26" fill="#4A4541"/>
<path d="M400 260 L425 290 L410 320 L440 350" stroke="#2A2522" stroke-width="7" fill="none"/>
<ellipse cx="430" cy="560" rx="160" ry="30" fill="#7E6A52" opacity=".5"/>
<circle cx="425" cy="300" r="90" fill="none" stroke="#D9443A" stroke-width="8"/>
<text x="600" y="120" font-size="28" font-weight="700" fill="#1F3A36">Bajante de fundición</text><text x="600" y="160" font-size="22" fill="#2B4F49">fisurada tras abrir el tabique</text>`))

export const conduits = url(wrap(900, 600, `
<rect width="900" height="600" fill="#D9D2C4"/>
<g fill="#E8E2D6"><rect x="0" y="0" width="900" height="600" opacity=".3"/></g>
<path d="M120 0 V420 H520 V600" stroke="#E07A2E" stroke-width="18" fill="none" stroke-dasharray="6 4"/>
<path d="M700 0 V300 H300 V600" stroke="#E07A2E" stroke-width="18" fill="none" stroke-dasharray="6 4"/>
<path d="M450 0 V160" stroke="#2F6FB5" stroke-width="14" fill="none" stroke-dasharray="6 4"/>
<rect x="100" y="400" width="44" height="44" rx="6" fill="#F4F1EA" stroke="#9F978A" stroke-width="4"/>
<rect x="680" y="280" width="44" height="44" rx="6" fill="#F4F1EA" stroke="#9F978A" stroke-width="4"/>
<rect x="430" y="150" width="44" height="44" rx="6" fill="#F4F1EA" stroke="#9F978A" stroke-width="4"/>
<rect y="540" width="900" height="60" fill="#B7AE9E"/>
<text x="880" y="40" font-size="24" text-anchor="end" fill="#1F3A36">Rozas de electricidad · salón</text>`))

function plan(v: 1 | 2, electric = false) {
  const kitchen = v === 2 ? '<rect x="560" y="300" width="120" height="50" fill="none" stroke="#1F3A36" stroke-width="3"/><text x="620" y="332" font-size="16" text-anchor="middle">isla</text>' : ''
  const dots = electric ? [[120, 120], [330, 120], [200, 360], [420, 360], [620, 140], [780, 380], [760, 120], [300, 260]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#E07A2E"/>`).join('') : ''
  return url(wrap(1000, 700, `
<rect width="1000" height="700" fill="#FBFAF7"/>
<g stroke="#1F3A36" stroke-width="10" fill="none">
<rect x="60" y="60" width="880" height="520"/>
<path d="M480 60 V250 M480 320 V580 M60 300 H220 M290 300 H480 M700 60 V200 M700 270 V580 M480 450 H560 M630 450 H700"/>
</g>
${kitchen}${dots}
<g font-size="24" fill="#1F3A36" text-anchor="middle" font-weight="700">
<text x="270" y="180">SALÓN · 28 m²</text><text x="590" y="190">COCINA</text><text x="820" y="320">DORMITORIO 1</text>
<text x="270" y="450">DORMITORIO 2</text><text x="590" y="520">BAÑO</text><text x="590" y="400" font-size="18" font-weight="400">pasillo</text>
</g>
<rect x="60" y="610" width="880" height="70" fill="#1F3A36"/>
<text x="80" y="652" font-size="22" fill="#fff">${electric ? 'Instalación eléctrica · puntos de luz y enchufes' : 'Planta reformada'} · Ponzano 42, 3.º B · E 1:50</text>
<text x="920" y="652" font-size="22" fill="#fff" text-anchor="end">${electric ? 'v1' : `v${v}`}</text>`))
}
export const planV1 = plan(1)
export const planV2 = plan(2)
export const planElectric = plan(1, true)

export const ganttPlan = url(wrap(1000, 520, `
<rect width="1000" height="520" fill="#FBFAF7"/>
<text x="40" y="50" font-size="28" font-weight="700" fill="#1F3A36">Plan de reforma por fases · Ponzano 42</text>
${['Demoliciones', 'Instalaciones', 'Tabiquería y techos', 'Alicatado', 'Carpintería y cocina', 'Pintura y entrega'].map((n, i) => {
    const starts = [0, 2, 5, 10, 14, 17], lens = [3, 7, 6, 5, 4, 3]
    return `<text x="40" y="${118 + i * 62}" font-size="20" fill="#1F3A36">${n}</text><rect x="${290 + starts[i] * 33}" y="${96 + i * 62}" width="${lens[i] * 33}" height="30" rx="5" fill="${i < 2 ? '#2B4F49' : '#D98B4F'}"/>`
  }).join('')}
<g font-size="16" fill="#2B4F49">${['oct', 'nov', 'dic', 'ene', 'feb'].map((m, i) => `<text x="${300 + i * 140}" y="480">${m}</text>`).join('')}</g>`))

export const licence = url(wrap(700, 900, `
<rect width="700" height="900" fill="#fff"/><rect x="40" y="40" width="620" height="90" fill="#F1F5F4"/>
<text x="350" y="95" font-size="26" font-weight="700" text-anchor="middle" fill="#1F3A36">Declaración responsable de reformas</text>
${Array.from({ length: 18 }, (_, i) => `<rect x="60" y="${170 + i * 34}" width="${[560, 520, 580, 430][i % 4]}" height="12" rx="6" fill="#E3ECE9"/>`).join('')}
<circle cx="560" cy="800" r="55" fill="none" stroke="#B8622E" stroke-width="5"/><text x="560" y="806" font-size="16" text-anchor="middle" fill="#B8622E">REGISTRADA</text>`))

export const roofTiles = url(wrap(900, 600, `
<rect width="900" height="600" fill="#E9E4DA"/>
<g>${Array.from({ length: 5 }, (_, r) => Array.from({ length: 4 }, (_, c) => `<path d="M${40 + c * 95} ${70 + r * 80} q47 -40 95 0 v60 h-95z" fill="#B5562B" stroke="#8E4220" stroke-width="3"/>`).join('')).join('')}</g>
<g>${Array.from({ length: 6 }, (_, r) => Array.from({ length: 4 }, (_, c) => `<rect x="${480 + c * 95 + (r % 2) * 20}" y="${70 + r * 67}" width="90" height="62" fill="#5E5A57" stroke="#3E3B39" stroke-width="3"/>`).join('')).join('')}</g>
<g font-size="28" font-weight="700" fill="#1F3A36" text-anchor="middle"><text x="230" y="545">A · Cerámica mixta</text><text x="680" y="545">B · Plana pizarra</text></g>`))

export const structure = url(wrap(900, 600, `
<rect width="900" height="600" fill="#BFD3DE"/><rect y="470" width="900" height="130" fill="#A08C70"/>
<g fill="#9C9A94"><rect x="100" y="160" width="40" height="310"/><rect x="430" y="160" width="40" height="310"/><rect x="760" y="160" width="40" height="310"/>
<rect x="80" y="140" width="740" height="30"/><rect x="80" y="300" width="740" height="26"/></g>
<g stroke="#5A6B5F" stroke-width="4">${Array.from({ length: 12 }, (_, i) => `<line x1="${110 + i * 60}" y1="60" x2="${110 + i * 60}" y2="140"/>`).join('')}</g>
<text x="40" y="560" font-size="24" fill="#fff">Encofrado del forjado de planta primera</text>`))

export const invoice = (n: string, concept: string, total: string) => url(wrap(700, 900, `
<rect width="700" height="900" fill="#fff"/>
<text x="50" y="90" font-size="34" font-weight="700" fill="#1F3A36">FACTURA</text><text x="650" y="90" font-size="22" text-anchor="end" fill="#2B4F49">${n}</text>
<text x="50" y="140" font-size="18" fill="#2B4F49">Estudio Lumbre Arquitectura · B00000001</text>
<rect x="50" y="200" width="600" height="2" fill="#E3ECE9"/>
<text x="50" y="250" font-size="20" fill="#1F3A36">${concept}</text>
<text x="650" y="250" font-size="20" text-anchor="end" fill="#1F3A36">${total}</text>
${Array.from({ length: 6 }, (_, i) => `<rect x="50" y="${300 + i * 34}" width="${[420, 360, 400, 300][i % 4]}" height="12" rx="6" fill="#F1F5F4"/>`).join('')}
<rect x="50" y="600" width="600" height="2" fill="#E3ECE9"/>
<text x="50" y="650" font-size="24" font-weight="700" fill="#1F3A36">TOTAL (IVA incl.)</text><text x="650" y="650" font-size="24" font-weight="700" text-anchor="end" fill="#1F3A36">${total}</text>
<circle cx="560" cy="790" r="55" fill="none" stroke="#2B4F49" stroke-width="5"/><text x="560" y="796" font-size="18" text-anchor="middle" fill="#2B4F49">PAGADA</text>`))

export const drywall = url(wrap(900, 600, `
<rect width="900" height="600" fill="#CFC8BB"/>
<g stroke="#B9B2A4" stroke-width="3">${Array.from({ length: 7 }, (_, i) => `<rect x="${30 + i * 120}" y="40" width="118" height="440" fill="${i < 4 ? '#ECEAE4' : '#D8D1C2'}"/>`).join('')}</g>
<g stroke="#9AA3A8" stroke-width="10">${Array.from({ length: 4 }, (_, i) => `<line x1="${520 + i * 120}" y1="40" x2="${520 + i * 120}" y2="480"/>`).join('')}</g>
<rect y="480" width="900" height="120" fill="#A79C88"/><rect x="600" y="420" width="140" height="80" fill="#F1EFEA" stroke="#B9B2A4" stroke-width="3"/>
<text x="40" y="560" font-size="24" fill="#fff">Placas de yeso en dormitorio 2 · media pared cerrada</text>`))

export const newPipe = url(wrap(900, 600, `
<rect width="900" height="600" fill="#D8D2C6"/>
<rect x="380" y="0" width="90" height="600" fill="#5B5550"/><rect x="380" y="200" width="90" height="230" fill="#E9E7E2"/><rect x="380" y="200" width="22" height="230" fill="#FFFFFF"/>
<rect x="370" y="190" width="110" height="20" fill="#8E9499"/><rect x="370" y="420" width="110" height="20" fill="#8E9499"/>
<text x="560" y="300" font-size="28" font-weight="700" fill="#1F3A36">Tramo nuevo de PVC</text><text x="560" y="340" font-size="22" fill="#2B4F49">bajante sustituida y probada</text>`))
