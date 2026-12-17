import { normalize } from './model.js'
import { summary } from './routes.js'

const fmt = (n) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
const clean = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const plate = (p) =>
  String(p || '')
    .toUpperCase()
    .replace(/[ -]/g, '') || 'Fără număr'
export const topics = [
  'Raport lunar',
  'Foi de verificat',
  'Șoferi fără foi',
  'Termene în 30 de zile',
  'Defecțiuni urgente',
  'Consum pe camion',
  'Cheltuieli în 3 luni',
  'Bonuri posibil duplicate',
]
export function answer(question, { sheets, users, docs, issues, costs, month, day }) {
  const q = clean(question)
  if (/internet|web|google|http|sterge|modifica|trimite|aproba foaia/.test(q))
    return ['Pot doar consulta datele BELACRIS. Alege una dintre analizele de mai sus.']
  if (/expir|termen|document|rca|itp/.test(q)) {
    if (!docs.ready) return ['Registrul comun nu este disponibil.']
    const due = docs.rows
      .filter((r) => !r.archived && r.expiry && Date.parse(r.expiry) - Date.parse(day) <= 30 * 86400000)
      .sort((a, b) => a.expiry.localeCompare(b.expiry))
    return [
      'Registrul comun · documente expirate sau scadente în următoarele 30 de zile · ' + due.length,
      ...due.map(
        (r) => r.plate + ' · ' + r.category + ' · ' + r.expiry + (r.expiry < day ? ' · expirat' : ''),
      ),
    ]
  }
  if (/defect|urgent|incident/.test(q)) {
    if (!issues.ready) return ['Registrul de defecțiuni nu este disponibil.']
    const rows = issues.rows.filter((r) => r.priority === 'Urgentă' && r.state !== 'Rezolvată')
    return [
      'Defecțiuni urgente deschise acum · ' + rows.length,
      ...rows.map((r) => r.plate + ' · ' + r.problem),
    ]
  }
  if (!month) return ['Selectează o lună.']
  const current = sheets.filter((s) => s.luna === month)
  if (/fara foi|nu .*complet|lipsesc|fara curs/.test(q)) {
    if (!users) return ['Verificarea tuturor conturilor este disponibilă doar administratorului principal.']
    const list = users.filter(
      (u) =>
        u.active &&
        u.role === 'sofer' &&
        !current.some((s) => s.ownerUid === u.id && s.continut?.parcurs?.some((r) => r.data || r.liber)),
    )
    return [
      month + ' · șoferi activi fără zile înregistrate · ' + list.length,
      ...list.map((u) => u.name || u.username || 'Șofer'),
    ]
  }
  const stats = current.map((s) => ({
    ...summary(normalize(s.continut)),
    name: s.ownerName,
    plate: plate(s.numar),
  }))
  if (/verific|gres|eror|incomplet/.test(q)) {
    const bad = stats.filter((s) => s.warnings.length)
    return [
      month + ' · foi cu avertizări · ' + bad.length + ' din ' + stats.length,
      ...bad.map((s) => s.name + ' · ' + s.plate + ' · ' + s.warnings.join(' / ')),
    ]
  }
  if (/consum|motorin|cheltui|cost|bon|duplicat/.test(q)) {
    if (!costs?.ready)
      return [
        'Deschide „Rapoarte financiare” și lasă secțiunea deschisă pentru a folosi datele încărcate acolo.',
      ]
    const all = costs.rows.filter((r) => !r.archived)
    const rows = all.filter((r) => r.date.startsWith(month))
    if (/duplicat|bon/.test(q)) {
      const groups = new Map()
      for (const r of rows) {
        const key = [
          r.date,
          plate(r.plate),
          r.category,
          fmt(r.amount) + ' ' + r.currency,
          r.litres + ' l',
        ].join(' · ')
        groups.set(key, (groups.get(key) || 0) + 1)
      }
      const matches = [...groups].filter(([, n]) => n > 1)
      return [
        month + ' · grupuri de verificat · ' + matches.length + ' (pot fi tranzacții diferite)',
        ...matches.map(([key, n]) => n + ' × ' + key),
      ]
    }
    if (/consum|motorin/.test(q)) {
      const litres = new Map()
      for (const r of rows)
        if (r.category === 'Motorină')
          litres.set(plate(r.plate), (litres.get(plate(r.plate)) || 0) + r.litres)
      const values = [...litres]
        .map(([p, l]) => {
          const km = stats.filter((s) => s.plate === p).reduce((n, s) => n + s.total, 0)
          return { p, l, km, rate: km ? (l * 100) / km : null }
        })
        .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1))
      return [
        month + ' · consum estimat din alimentări · ' + values.length + ' vehicule',
        ...values.map(
          (v) =>
            v.p +
            ' · ' +
            fmt(v.l) +
            ' l · ' +
            (v.km ? fmt(v.rate) + ' l/100 km' : 'fără kilometri declarați'),
        ),
      ]
    }
    return [
      'Cheltuieli pentru ultimele 3 luni până la ' + month,
      ...[2, 1, 0].map((offset) => {
        const m = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 - offset, 1))
          .toISOString()
          .slice(0, 7)
        const items = all.filter((r) => r.date.startsWith(m))
        return (
          m +
          ' · ' +
          (items.length
            ? ['RON', 'EUR']
                .map((c) => fmt(items.reduce((n, r) => n + (r.currency === c ? r.amount : 0), 0)) + ' ' + c)
                .join(' · ')
            : 'fără înregistrări')
        )
      }),
    ]
  }
  if (/raport|kilometr|\bkm\b|clasament|rezumat/.test(q))
    return [
      month +
        ' · ' +
        stats.length +
        ' foi · ' +
        fmt(stats.reduce((n, s) => n + s.total, 0)) +
        ' km declarați',
      ...stats
        .sort((a, b) => b.total - a.total)
        .map((s) => s.plate + ' · ' + s.name + ' · ' + fmt(s.total) + ' km · ' + s.count + ' curse'),
    ]
  return ['Nu am recunoscut întrebarea. Alege o analiză din listă.']
}
