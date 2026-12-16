const date = ['data', 'DATA'],
  km = ['km', 'KM BORD'],
  sign = ['semnatura', 'SEMNĂTURĂ']
const sources = [
  ['sediu', 'SEDIU SOCIETATE'],
  ['peco', 'STAȚIE PECO'],
]
const stop = (n) => [
  ['km' + n, 'KM ÎN BORD'],
  ['loc' + n, 'LOCUL'],
  ['localitate' + n, 'LOCALITATEA'],
]
const fields = {
  stare: [date, ['stare', 'STAREA AUTOVEHICULULUI'], sign],
  alimentari: [date, km, sources[0], ['peco', 'ACREDITATĂ'], ['altele', 'ALTELE'], sign],
  ulei: [date, ['schimb', 'SCHIMB ULEI'], km, ['completare', 'COMPLETARE ULEI'], ...sources],
  adblue: [date, km, ['cantitate', 'CANTITATEA'], ...sources],
  revizii: [date, km, ['aspecte', 'ASPECTE VIZATE']],
  parbrizol: [
    ['int', 'INT'],
    ['ext', 'EXT'],
  ],
  reparatii: [date, ['descriere', 'REPARAȚII EFECTUATE'], ['locatie', 'LOCAȚIA'], ['km', 'KILOMETRI']],
  lichid: [date, ['cantitate', 'ALIMENTARE LICHID PARBRIZ'], ...sources],
  stationari: [date, ['da', 'DA'], ['nu', 'NU'], ['locatie', 'LOCAȚIA'], ['motiv', 'MOTIVUL']],
  totaluri: [['curse', 'TOTAL NUMĂR CURSE'], ['km', 'TOTAL KILOMETRI PARCURȘI'], sign],
  parcurs: [
    date,
    ['kmPlecare', 'KM PLECARE'],
    ['locPlecare', 'LOCUL PLECĂRII'],
    ['localitatePlecare', 'LOCALITATEA'],
    ...stop(1),
    ...stop(2),
    ...stop('Sosire'),
    ['cuUrban', 'URBAN'],
    ['cuExtra', 'EXTRAURBAN'],
    ['faraUrban', 'URBAN'],
    ['faraExtra', 'EXTRAURBAN'],
    sign,
  ],
}
const counts = {
  stare: 4,
  alimentari: 4,
  ulei: 3,
  adblue: 3,
  revizii: 3,
  parbrizol: 3,
  reparatii: 5,
  lichid: 5,
  stationari: 5,
  totaluri: 4,
  parcurs: 41,
}
export function normalize(data = {}) {
  const result = { numar: '', data: '', sofer: '', ...data }
  for (const [key, count] of Object.entries(counts)) {
    const rows = Array.isArray(data[key]) ? data[key] : []
    result[key] = Array.from({ length: Math.max(count, rows.length) }, (_, i) => rows[i] || {})
  }
  return result
}
function grid(keys, widths, headers) {
  const columns = keys.flatMap((section) => fields[section].map(([key, title]) => ({ section, key, title })))
  return { keys, columns, widths, headers: headers || [columns.map((c) => [c.title])] }
}
const labels = (key, start, end, height = 1) =>
  fields[key].slice(start, end).map(([, title]) => [title, 1, height])
export const grids = [
  grid(
    ['stare', 'alimentari'],
    [24, 43, 32, 13, 10, 51, 29, 40, 33],
    [
      [
        ['STAREA AUTOVEHICULULUI', 3],
        ['ALIMENTĂRI', 6],
      ],
      [
        ...labels('stare', 0, 3, 2),
        ...labels('alimentari', 0, 3, 2),
        ['STAȚIE PECO', 2],
        ['SEMNĂTURĂ', 1, 2],
      ],
      labels('alimentari', 3, 5),
    ],
  ),
  grid(
    ['ulei', 'adblue', 'revizii', 'parbrizol'],
    [14, 17, 13, 26, 20, 16, 15, 12, 22, 20, 18, 15, 12, 37, 10, 10],
    [
      [
        ['ULEI', 6],
        ['ADBLUE', 5],
        ['REVIZII', 3],
        ['PARBRIZOL', 2],
      ],
      ['ulei', 'adblue', 'revizii', 'parbrizol'].flatMap((k) => labels(k)),
    ],
  ),
  grid(['reparatii'], [14, 75, 99, 89]),
  grid(['lichid'], [14, 75, 99, 89]),
  grid(
    ['stationari'],
    [14, 35, 40, 99, 89],
    [
      [
        ['DATA', 1, 2],
        ['STAȚIONARE ÎN DEPLASARE', 2],
        ['LOCAȚIA', 1, 2],
        ['MOTIVUL', 1, 2],
      ],
      [['DA'], ['NU']],
    ],
  ),
  grid(['totaluri'], [89, 99, 89]),
  grid(
    ['parcurs'],
    [15, 17, 17, 15, 12, 15, 22, 12, 15, 15, 12, 15, 15, 15, 17, 15, 15, 14],
    [
      [
        ...labels('parcurs', 0, 4, 3),
        ['STAȚIA INTERMEDIARĂ', 3],
        ['STAȚIA INTERMEDIARĂ', 3],
        ['SOSIRE', 3],
        ['TOTAL KM EFECTUAȚI', 4],
        ['SEMNĂTURĂ', 1, 3],
      ],
      [...labels('parcurs', 4, 13, 2), ['CU ÎNCĂRCĂTURĂ', 2], ['FĂRĂ ÎNCĂRCĂTURĂ', 2]],
      labels('parcurs', 13, 17),
    ],
  ),
]
export function tables(data) {
  const list = [...grids]
  const signed = ['ulei', 'adblue', 'revizii'].filter((k) => data[k].some((row) => row.semnatura))
  if (signed.length)
    list.splice(2, 0, {
      keys: signed,
      widths: signed.map(() => 1),
      headers: [signed.map((k) => ['SEMNĂTURĂ ' + k.toUpperCase()])],
      columns: signed.map((section) => ({ section, key: 'semnatura', title: 'Semnătură' })),
    })
  return list.map((g) => ({ ...g, length: Math.max(...g.keys.map((k) => data[k].length)) }))
}
// Both the on-screen sheet and DOCX use these two physical rows per journey.
export function routeRows(columns, row) {
  const full = (c) => ({ ...c, rowSpan: 2 })
  const groups = [
    { start: 13, title: 'Cu încărcătură' },
    { start: 15, title: 'Fără încărcătură' },
  ]
  const subtotals = groups.map(({ start, title }) => ({
    key: 'subtotal' + start,
    title,
    span: 2,
    start,
    subtotal: totalKilometri(
      row,
      columns.slice(start, start + 2).map((c) => c.key),
    ),
  }))
  return [[...columns.slice(0, 13).map(full), ...subtotals, full(columns[17])], columns.slice(13, 17)]
}
export function totalKilometri(row, chei = ['cuUrban', 'cuExtra', 'faraUrban', 'faraExtra']) {
  if (chei.every((k) => String(row?.[k] ?? '').trim() === '')) return ''
  const valori = chei.map((k) => {
    const text = String(row?.[k] ?? '')
      .trim()
      .replace(',', '.')
    if (!text) return 0
    if (!/^\d+(\.\d+)?$/.test(text)) return NaN
    return Number(text)
  })
  if (valori.some((n) => !Number.isFinite(n))) return 'Verifica datele'
  return String(Math.round(valori.reduce((a, b) => a + b, 0) * 100) / 100)
}

export const dailySections = ['stare', 'alimentari', 'ulei', 'adblue', 'revizii', 'parbrizol', 'stationari']

// Preserve source indices even when the daily entries are out of chronological order.
export function dayIndices(rows, day) {
  const [year, month, date] = day.split('-')
  const matches = []
  let free = rows.length
  rows.forEach((row, i) => {
    const raw = String(row.data ?? '').trim()
    const parts = raw.match(/^(\d{1,2})(?:[./-](\d{1,2})(?:[./-](\d{2}|\d{4}))?)?\.?$/)
    if (
      raw === day ||
      (parts &&
        +parts[1] === +date &&
        (!parts[2] || +parts[2] === +month) &&
        (!parts[3] || parts[3] === year || parts[3] === year.slice(2)))
    )
      matches.push(i)
    if (free === rows.length && Object.values(row).every((v) => String(v ?? '').trim() === '')) free = i
  })
  return matches.length ? matches : [free]
}

export function dateLabel(row, fallback = '') {
  if (row?.liber) return 'Liber'
  const value = String(row?.data || fallback)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('.') : value
}

export function routeHeading(title) {
  return title.replace('EXTRAURBAN', 'EXTRA\u200bURBAN').replace('LOCALITATEA', 'LOCALI\u200bTATEA')
}
