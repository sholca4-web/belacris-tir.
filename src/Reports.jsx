import { useState } from 'react'
import { useFleet } from './fleet'
import { cleanPlate, today } from './central'
import { summary } from './routes'
import { normalize } from './model'
import './reports.css'
const fmt = (n) => (n === null ? '—' : n.toLocaleString('ro-RO', { maximumFractionDigits: 2 }))
export function Reports({ sheets }) {
  const [open, set] = useState(false),
    [months, choose] = useState(3),
    [end, until] = useState(today().slice(0, 7)),
    [msg, show] = useState('')
  const costs = useFleet('costuri', null, open)
  const dates = Array.from({ length: months }, (_, i) =>
    new Date(Date.UTC(+end.slice(0, 4), +end.slice(5) - months + i, 1)).toISOString().slice(0, 7),
  )
  const rows = []
  for (const m of dates) {
    const group = new Map()
    function item(key) {
      const plate = cleanPlate(key) || 'Nespecificat'
      if (!group.has(plate)) group.set(plate, { m, plate, km: 0, l: 0, RON: 0, EUR: 0 })
      return group.get(plate)
    }
    sheets
      .filter((s) => s.luna === m)
      .forEach((s) => (item(s.numar).km += summary(normalize(s.continut)).total))
    costs.rows
      .filter((r) => !r.archived && r.date.startsWith(m))
      .forEach((r) => {
        const x = item(r.plate)
        x[r.currency] += r.amount
        x.l += r.litres
      })
    for (const x of group.values()) {
      const rate = x.km && x.l ? (100 * x.l) / x.km : null
      const before = rows.filter((r) => r.plate === x.plate && r.rate)
      const mean = before.reduce((n, r) => n + r.rate, 0) / before.length
      rows.push({
        ...x,
        rate,
        flag: before.length >= 2 && Math.abs(rate / mean - 1) > 0.25 && rate > 0,
        ron: x.km ? x.RON / x.km : null,
        eur: x.km ? x.EUR / x.km : null,
      })
    }
  }
  const headings = [
    'Lună',
    'Vehicul',
    'Km',
    'Litri',
    'L/100 km',
    'RON',
    'EUR',
    'RON/km',
    'EUR/km',
    'Verifică',
  ]
  const values = rows.map((r) => [
    r.m,
    r.plate,
    r.km,
    r.l,
    r.rate,
    r.RON,
    r.EUR,
    r.ron,
    r.eur,
    r.flag ? 'Da' : '',
  ])
  async function excel() {
    try {
      const { default: write } = await import('write-excel-file/browser')
      await write([headings, ...values]).toFile('Raport-' + end + '.xlsx')
    } catch {
      show('Export nereușit.')
    }
  }
  return (
    <details className="ops finance" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>Rapoarte financiare · comparații pe camion</summary>
      <div className="opline">
        <label>
          Până la
          <input type="month" value={end} onChange={(e) => e.target.value && until(e.target.value)} />
        </label>
        <select aria-label="Perioada raportului" value={months} onChange={(e) => choose(+e.target.value)}>
          {[3, 6, 12].map((n) => (
            <option key={n} value={n}>
              {n} luni
            </option>
          ))}
        </select>
        <button disabled={!values.length || !costs.ready} onClick={excel}>
          Excel · raport
        </button>
        <button disabled={!values.length || !costs.ready} onClick={() => window.print()}>
          Tipărește / PDF
        </button>
      </div>
      {costs.error || msg}
      {['RON', 'EUR'].map((c) => {
        const sums = dates.map((m) => rows.filter((r) => r.m === m).reduce((n, r) => n + r[c], 0))
        return (
          <div key={c}>
            <b>
              {fmt(sums.reduce((a, b) => a + b, 0))} {c}
            </b>
            {sums.map((n, i) => (
              <div className="trend" key={dates[i]}>
                {dates[i]} <meter min={0} max={Math.max(...sums, 1)} value={n} />
                {fmt(n)}
              </div>
            ))}
          </div>
        )
      })}
      <p>
        Consumul estimat folosește alimentările din lună. „Verifică” indică o abatere de peste 25% față de
        media a minimum două luni anterioare din selecție.
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              {headings.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {values.map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j}>{typeof v === 'string' ? v : fmt(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
