import { answer, topics } from './groot.js'
import { totalKilometri } from './model.js'
const clean = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[?!,]/g, ' ')
    .trim()
const months =
  'ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie noiembrie decembrie'.split(
    ' ',
  )
const iso = (d) => new Date(d).toISOString().slice(0, 10)
const shift = (day, n) => iso(Date.parse(day) + 86400000 * n)
const pad = (n) => String(n).padStart(2, '0')
function valid(s) {
  return Number.isFinite(Date.parse(s)) && iso(s) === s
}
function monthRange(m) {
  const [y, n] = m.split('-').map(Number)
  return [m + '-01', iso(Date.UTC(y, n, 0))]
}
export function period(question, day, fallback) {
  const q = clean(question),
    year = day.slice(0, 4)
  const dates = [
    ...q.matchAll(
      new RegExp(
        '\\b(?:(\\d{4}-\\d{2}-\\d{2})|(\\d{1,2})(?:[./-](\\d{1,2})| +(' +
          months.join('|') +
          '))(?:[./ -](\\d{4}))?)\\b',
        'g',
      ),
    ),
  ].map(
    ([, full, d, m, name, y]) => full || [y || year, pad(m || months.indexOf(name) + 1), pad(d)].join('-'),
  )
  if (dates.length) {
    if (dates.length > 2 || !dates.every(valid) || dates[0] > dates.at(-1)) return null
    return [dates[0], dates.at(-1)]
  }
  const span = q.match(/ultim\w* (\d+) (?:de )?zile/)
  if (span) return +span[1] > 0 && +span[1] <= 366 ? [shift(day, 1 - span[1]), day] : null
  if (/\b(azi|astazi|ieri)\b/.test(q)) return Array(2).fill(q.includes('ieri') ? shift(day, -1) : day)
  const prev = /trecut|anterioar|precedent/.test(q)
  if (/saptaman|saptma/.test(q)) {
    const start = shift(day, -((new Date(day).getUTCDay() + 6) % 7) - (prev ? 7 : 0))
    return [start, shift(start, 6)]
  }
  const m = months.findIndex((n) => q.split(' ').includes(n)),
    y = q.match(/\b20\d\d\b/)?.[0]
  if (m >= 0) return monthRange((y || year) + '-' + pad(m + 1))
  if (/\bluna\b/.test(q)) return monthRange((prev ? shift(day.slice(0, 7) + '-01', -1) : day).slice(0, 7))
  if (y || /\banul\b/.test(q)) {
    const a = y || Number(year) - Number(prev)
    return [a + '-01-01', a + '-12-31']
  }
  return fallback
}
function stamp(raw, month) {
  const s = String(raw || '').trim(),
    p = s.match(/^(\d{1,2})(?:[./-](\d{1,2})(?:[./-](\d{2}|\d{4}))?)?\.?$/)
  const date = p
    ? [p[3] ? p[3].padStart(4, '20') : month.slice(0, 4), pad(p[2] || month.slice(5)), pad(p[1])].join('-')
    : s
  return date.startsWith(month + '-') && valid(date) ? date : ''
}
function people(d) {
  const map = new Map(d.sheets.map((s) => [s.ownerUid, s.ownerName]))
  for (const u of d.users || []) if (u.role === 'sofer') map.set(u.id, u.name || u.username)
  return [...map].filter(([id, name]) => id && name)
}
const fuel = (r) => r.category === 'Motorină' && Number(r.litres) > 0
const round = (n) => Math.round(n * 100) / 100
export function digest(d) {
  const { docs, issues, day, costs, waiting } = d
  const lines = [
    'Foi spre aprobare · ' + waiting,
    docs.ready
      ? 'Documente expirate · ' + docs.rows.filter((r) => !r.archived && r.expiry && r.expiry < day).length
      : 'Registru în curs de încărcare',
    issues.ready
      ? 'Defecțiuni urgente · ' +
        issues.rows.filter((r) => r.state !== 'Rezolvată' && r.priority === 'Urgentă').length
      : 'Defecțiuni indisponibile',
  ]
  const month = day.slice(0, 7)
  const active = d.users
    ? d.users.filter((u) => u.active && u.role === 'sofer').map((u) => [u.id, u.name || u.username])
    : people(d)
  for (const [id, name] of active) {
    const days = new Set(
      d.sheets
        .filter((s) => s.ownerUid === id && s.luna === month)
        .flatMap((s) => (s.continut?.parcurs || []).map((r) => stamp(r.data, month)))
        .filter((x) => x && x < day),
    )
    const missing = Number(day.slice(-2)) - 1 - days.size
    if (missing) lines.push(name + ' · ' + missing + ' zile calendaristice fără dată în foi, până ieri')
  }
  if (!costs?.ready) lines.push('Pentru verificarea sumelor deschide rapoartele financiare.')
  else {
    const rows = costs.rows.filter(
      (r) => !r.archived && r.date >= shift(day, -89) && r.date <= day && r.amount > 0,
    )
    const alerts = rows.filter((r) => {
      if (!r.date.startsWith(month)) return false
      const peers = rows
        .filter((t) => t !== r && r.currency === t.currency && r.category === t.category)
        .map((t) => +t.amount)
        .sort((a, b) => a - b)
      return peers.length >= 3 && r.amount > 2 * peers[Math.floor(peers.length / 2)]
    })
    lines.push(
      'Sume peste dublul valorii mediane superioare din aceeași categorie și monedă în 90 de zile (minim 3 alte bonuri) · ' +
        alerts.length,
      ...alerts.map((r) => [r.date, r.plate, r.category, r.amount, r.currency].join(' ')),
    )
  }
  return lines
}
function near(a, b) {
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false
  if (a.length === b.length) return [...a].filter((c, i) => b[i] !== c).length === 1
  const [x, y] = a.length > b.length ? [a, b] : [b, a]
  return [...x].some((_, i) => x.slice(0, i) + x.slice(i + 1) === y)
}
export function ask(question, d, ctx = {}) {
  const q = clean(question),
    all = people(d),
    message = (...lines) => ({ lines, ctx })
  if (/internet|web|google|http|sterge|modifica|trimite|aproba/.test(q))
    return message('Pot doar consulta datele BELACRIS.')
  if (
    topics.includes(question) ||
    /expir|termen|document|defect|urgent|incident|rca|itp|duplicat|fara foi/.test(q)
  ) {
    const result = message(...answer(question, d))
    if (/expir|termen|document|rca|itp/.test(q) && d.docs.ready)
      result.docs = d.docs.rows.filter(
        (r) => !r.archived && r.file && r.expiry && r.expiry <= shift(d.day, 30),
      )
    return { ...result, ctx: {} }
  }
  const words = q.replace(/\.$/, '').split(/[\s-]+/),
    match = all.filter(([, name]) =>
      clean(name)
        .split(/[\s-]+/)
        .some((w) => w.length >= 2 && words.includes(w)),
    )
  const exact = match.filter(([, name]) => (' ' + q + ' ').includes(' ' + clean(name) + ' '))
  const found = exact.length && !/compar|versus|\bvs\b/.test(q) ? exact : match,
    compare = /compar|versus|\bvs\b/.test(q)
  if (found.length > (compare ? 2 : 1))
    return message('Precizează numele complet.', ...found.map((x) => x[1]))
  const intent = /istoric/.test(q)
    ? 'history'
    : /clasament|\btop\b/.test(q)
      ? 'top'
      : /fisa|foaia|fise|foi/.test(q)
        ? 'sheet'
        : /liber/.test(q)
          ? 'off'
          : /motorin|litri|aliment/.test(q)
            ? 'fuel'
            : /camion|tir\b/.test(q)
              ? 'truck'
              : /\bkm\b|kilometr|parcurs/.test(q)
                ? 'km'
                : null
  const follow = compare || /^dar\b/.test(q) || /^(ieri|azi|luna|saptamana|anul|ultimele)\b/.test(q)
  const kind = intent || (compare ? 'km' : follow && ctx.kind)
  if (!kind) return message(...answer(question, d))
  const range = period(q, d.day, (follow || !found.length ? ctx.range : null) || monthRange(d.month))
  if (!range) return message('Verifică datele și ordinea intervalului.')
  const [start, end] = range,
    inside = (x) => x >= start && x <= end
  let ids = found.map((x) => x[0])
  if (kind === 'top' || kind === 'history') ids = all.map((x) => x[0])
  else if (compare && !ids.length && /^compara(-i)?$/.test(q))
    ids = [...new Set([...(ctx.ids || []), ...ids])].slice(-2)
  else if (
    !ids.length &&
    !compare &&
    /^(dar )?(ieri|azi|luna trecuta|saptamana trecuta|anul acesta|ultimele \d+ zile|cate zile libere|ce camion|cati litri)$/.test(
      q,
    )
  )
    ids = ctx.ids?.slice(-1) || []
  if (!ids.length || (compare && ids.length !== 2)) {
    const suggestions = all.filter(([, name]) =>
      clean(name)
        .split(' ')
        .some((n) => words.some((w) => near(w, n))),
    )
    return message(
      compare ? 'Precizează doi șoferi.' : 'Precizează șoferul folosind numele din aplicație.',
      ...suggestions.map((x) => 'Te referi la ' + x[1] + '?'),
    )
  }
  const next = { kind, range, ids: [...new Set([...(ctx.ids || []), ...ids])].slice(-2) }
  if (['top', 'history'].includes(kind)) next.ids = []
  const names = new Map(all),
    lines = [start === end ? start : start + ' – ' + end]
  if (kind === 'truck' && !compare)
    return {
      ctx: next,
      lines: ids.map(
        (id) =>
          names.get(id) +
          ' · alocare actuală · ' +
          (d.assignments.find((a) => a.id === id)?.truck || 'indisponibilă'),
      ),
    }
  const sheets = d.sheets.filter(
    (s) => ids.includes(s.ownerUid) && s.luna >= start.slice(0, 7) && s.luna <= end.slice(0, 7),
  )
  if (kind === 'history') {
    const plate = (s) => clean(s).replace(/[ -]/g, '')
    const rows = d.sheets
      .filter((s) => s.numar && plate(q).includes(plate(s.numar)))
      .sort((a, b) => b.luna.localeCompare(a.luna))
    return {
      ctx: next,
      lines: [rows.length ? 'Istoric din toate foile încărcate' : 'Scrie numărul camionului după „Istoric”.'],
      sheets: rows,
      table: [['Luna', 'Camion', 'Șofer'], ...rows.map((s) => [s.luna, s.numar, s.ownerName])],
    }
  }
  if (kind === 'fuel' && !d.costs?.ready)
    return message('Deschide rapoartele financiare și repetă întrebarea.')
  const table = [['Șofer', 'Km', 'Zile libere', 'Litri înregistrați']],
    links = []
  for (const id of ids) {
    const days = new Set(),
      kms = [],
      name = names.get(id)
    let skipped = 0,
      invalid = 0
    for (const s of sheets.filter((s) => s.ownerUid === id)) {
      let hit = false
      for (const r of s.continut?.parcurs || []) {
        const date = stamp(r.data, s.luna),
          km = totalKilometri(r)
        if (!date) {
          if (r.liber || r.data || km) skipped++
          continue
        }
        if (!inside(date)) continue
        hit = true
        if (r.liber) days.add(date)
        else if (km !== '' && Number.isFinite(+km)) kms.push(+km)
        else invalid++
      }
      if (hit || start !== end) links.push(s)
    }
    if (skipped || invalid)
      lines.push(
        name +
          ' · ' +
          skipped +
          ' rânduri fără dată validă în foile consultate · ' +
          invalid +
          ' fără km valizi în interval',
      )
    const litres = d.costs?.ready
      ? d.costs.rows
          .filter((r) => !r.archived && r.uid === id && inside(r.date) && fuel(r))
          .map((r) => +r.litres)
      : []
    const sum = (a) => (a.length ? round(a.reduce((x, y) => x + y, 0)) : '—')
    table.push([name, sum(kms), days.size || '—', sum(litres)])
    if (kind === 'off' && days.size) lines.push([...days].sort().join(', '))
  }
  if (kind === 'top')
    table.splice(
      1,
      Infinity,
      ...table.slice(1).sort((a, b) => (parseFloat(b[1]) || 0) - (parseFloat(a[1]) || 0)),
    )
  lines.push('— fără valori înregistrate. Litrii provin din bonurile introduse de șofer.')
  if (!links.length && kind === 'sheet') lines.push('Nicio fișă cu înregistrări pentru perioada cerută.')
  return { ctx: next, lines, table, sheets: links, date: start === end ? start : '' }
}
