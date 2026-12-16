import { useState } from 'react'
import { departure, filled, numberKm, summary } from './routes'
const fmt = (n) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
export function TripTools({ data, month, change, undo, submit, review, canSend, message }) {
  const { count, warnings, total, days } = summary(data)
  const [trip, set] = useState(null)
  const i = data.parcurs.findLastIndex(filled) + 1
  const prev = departure(data.parcurs, i)
  const km = trip ? numberKm(trip.kmSosire) - numberKm(trip.kmPlecare) : NaN
  const [today] = useState(() => new Date())
  const last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate()
  const date = month + '-' + String(Math.min(last, today.getDate())).padStart(2, '0')
  function add(e) {
    e.preventDefault()
    const rows = [...data.parcurs]
    const { category, ...row } = trip
    rows[i] = { ...row, [category]: String(Math.round(km * 100) / 100) }
    change((f) => ({ ...f, parcurs: rows }), 'Cursă nouă · rândul ' + (i + 1))
    set(null)
  }
  return (
    <div className="ops no-print">
      <div className="opline">
        <strong>
          {count} curse · {fmt(total)} km declarați
        </strong>
        {change && (
          <>
            <button
              onClick={() =>
                set({ ...prev, data: date, kmSosire: '', localitateSosire: '', locSosire: '', category: '' })
              }
            >
              + Cursă rapidă
            </button>
            <button disabled={!undo} onClick={undo}>
              Anulează modificarea
            </button>
            <button disabled={!canSend || warnings.length > 0} onClick={submit}>
              Trimite spre aprobare
            </button>
          </>
        )}
        <b>{review?.state || 'În lucru'}</b> {review?.note} {message}
      </div>
      <details open={false}>
        <summary>
          {warnings.length ? 'De verificat · ' + warnings.length : 'Verificări trecute'} · Totaluri pe zile
        </summary>
        {warnings.map((t) => (
          <p key={t}>{t}</p>
        ))}
        {[...days].map(([d, n]) => (
          <p key={d}>
            {d} · {fmt(n)} km
          </p>
        ))}
      </details>
      {trip && change && (
        <form onSubmit={add}>
          <label>
            Data cursei
            <input
              type="date"
              min={month + '-01'}
              max={month + '-' + last}
              required
              value={trip.data}
              onChange={(e) => set({ ...trip, data: e.target.value })}
            />
          </label>
          {['Plecare', 'Sosire'].flatMap((end) =>
            ['km', 'localitate', 'loc'].map((k) => {
              const field = k + end
              return (
                <label key={field}>
                  {{ km: 'Km', localitate: 'Localitate', loc: 'Loc' }[k]} {end.toLowerCase()}
                  <input
                    required={k !== 'loc'}
                    list={k === 'localitate' ? 'towns' : undefined}
                    value={trip[field]}
                    onChange={(e) => set({ ...trip, [field]: e.target.value })}
                  />
                </label>
              )
            }),
          )}
          <datalist id="towns">
            {[
              ...new Set(
                data.parcurs.flatMap((r) => [r.localitatePlecare, r.localitateSosire]).filter(Boolean),
              ),
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </datalist>
          <label>
            Încadrare
            <select
              required
              value={trip.category}
              onChange={(e) => set({ ...trip, category: e.target.value })}
            >
              <option value="">Alege categoria</option>
              <option value="cuUrban">Cu încărcătură · urban</option>
              <option value="cuExtra">Cu încărcătură · extraurban</option>
              <option value="faraUrban">Fără încărcătură · urban</option>
              <option value="faraExtra">Fără încărcătură · extraurban</option>
            </select>
          </label>
          <small>Pentru curse mixte folosește tabelul.</small>
          <button disabled={!Number.isFinite(km) || km < 0}>Adaugă {km >= 0 ? fmt(km) + ' km' : ''}</button>
          <button type="button" onClick={() => set(null)}>
            Renunță
          </button>
        </form>
      )}
    </div>
  )
}
