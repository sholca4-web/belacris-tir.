import { totalKilometri, dateLabel } from './model.js'
export const filled = (r) => Object.values(r || {}).some((v) => String(v ?? '').trim())
export const numberKm = (v) =>
  /^\d+([.,]\d+)?$/.test(String(v ?? '').trim()) ? Number(String(v).trim().replace(',', '.')) : NaN
export function departure(rows, i) {
  const last = rows
    .slice(0, i)
    .reverse()
    .find((r) => !r.liber && filled(r))
  return {
    kmPlecare: last?.kmSosire || '',
    locPlecare: last?.locSosire || '',
    localitatePlecare: last?.localitateSosire || '',
  }
}
export function summary(data) {
  const warnings = [],
    days = new Map()
  let total = 0,
    count = 0,
    previous
  data.parcurs.forEach((r, i) => {
    if (!filled(r) || r.liber) return
    count++
    const issue = (msg) => warnings.push('Rândul ' + (i + 1) + ' · ' + msg)
    const start = numberKm(r.kmPlecare),
      end = numberKm(r.kmSosire)
    const km = numberKm(totalKilometri(r))
    if (!r.data || !r.localitatePlecare || !r.localitateSosire) issue('Lipsesc data sau localitățile')
    if (!Number.isFinite(start + end)) issue('Verifică kilometrajul de plecare și de sosire')
    else if (end < start) issue('Kilometrajul de sosire este mai mic decât cel de plecare')
    else if (Number.isFinite(km) && Math.abs(end - start - km) > 0.01)
      issue('Bord ' + (end - start).toFixed(2) + ' km, declarați ' + km + ' km')
    if (previous > start) issue('Plecare sub kilometrajul cursei anterioare')
    previous = end
    if (!Number.isFinite(km)) issue('Completează kilometrii pe categorii')
    else {
      total += km
      const key = dateLabel(r) || 'Fără dată'
      days.set(key, (days.get(key) || 0) + km)
    }
  })
  if (!data.numar || !data.sofer) warnings.push('Completează camionul și șoferul')
  if (!data.parcurs.some(filled)) warnings.push('Completează o cursă sau marchează o zi liberă')
  return { warnings, total, count, days }
}
