import { dayIndices } from './model'
import { summary, filled } from './routes'
import { today } from './central'
export function Calendar({ dates, day, setDay, data, edit }) {
  const now = today()
  const labels = { free: 'Liber', ok: 'Completă', bad: 'Incompletă', none: 'Lipsește', future: 'Viitoare' }
  const cells = dates.map((d) => {
    const indices = dayIndices(data.parcurs, d).filter((i) => data.parcurs[i]?.data)
    const rows = indices.map((i) => data.parcurs[i])
    const state = !rows.length
      ? d > now
        ? 'future'
        : 'none'
      : rows.every((r) => r.liber)
        ? 'free'
        : rows.some((r) => r.liber) || summary({ ...data, parcurs: rows }).warnings.length
          ? 'bad'
          : 'ok'
    return { d, state, index: indices[0] }
  })
  function go({ d, index }) {
    setDay(d)
    if (index === undefined && edit && confirm('Adaugi un rând pentru ' + d + '?')) {
      index = data.parcurs.findLastIndex(filled) + 1
      edit('parcurs', index, 'data', d)
    }
    if (index !== undefined)
      requestAnimationFrame(() => {
        const row = document.querySelector('[data-route="' + index + '"]')
        row?.scrollIntoView({ block: 'center', inline: 'nearest' })
        row?.animate([{ background: '#f3ce56' }, { background: 'transparent' }], 1800)
      })
  }
  const current = cells.find((c) => c.d === now)
  return (
    <details className="ops no-print calendar">
      <summary>Calendar · {cells.filter((c) => c.state === 'none').length} zile fără înregistrări</summary>
      <div className="opline">
        {current && <button onClick={() => go(current)}>Mergi la ziua de astăzi</button>}
        {Object.entries(labels).map(([k, v]) => (
          <span className={k} key={k}>
            {v}
          </span>
        ))}
      </div>
      <div className="week">
        {['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'].map((v) => (
          <b key={v}>{v}</b>
        ))}
        {cells.map((c, i) => (
          <button
            key={c.d}
            className={c.state}
            aria-pressed={day === c.d}
            title={c.d + ' · ' + labels[c.state]}
            aria-label={c.d + ' · ' + labels[c.state]}
            style={i ? {} : { gridColumn: ((new Date(c.d + 'T12:00').getDay() + 6) % 7) + 1 }}
            onClick={() => go(c)}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </details>
  )
}
