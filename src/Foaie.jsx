import { useState } from 'react'
import { dailySections, dayIndices } from './model'
import { tables, totalKilometri } from './model'
import './FoaieModel.css'

export default function Foaie({ data, edit, sign, header, month }) {
  const [day, setDay] = useState('')
  const [year, number] = (month || '').split('-')
  const count = new Date(+year, +number, 0).getDate()
  const dates = Array.from({ length: count }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'))
  const indices = day ? Object.fromEntries(dailySections.map((k) => [k, dayIndices(data[k], day)])) : {}
  const position = dates.indexOf(day)

  function info(key, label, type = 'text') {
    return (
      <label>
        {label}{' '}
        {header && <input type={type} value={data[key]} onChange={(e) => header(key, e.target.value)} />}
        <span className={header ? 'print-value' : ''}>{data[key]}</span>
      </label>
    )
  }
  function field({ section, key, title }, visible) {
    const daily = dailySections.includes(section)
    const stamp = daily && day ? day : undefined
    const i = stamp ? indices[section][visible] : visible
    if (i === undefined) return null
    if (stamp && key === 'data') return stamp.split('-').reverse().join('.')

    const row = data[section][i] ?? ((section === 'parcurs' || stamp) && edit ? {} : null)
    if (!row) return null
    const value = row[key] ?? ''
    const label = section + ' ' + (visible + 1) + ' ' + title
    if (key === 'semnatura') {
      const img = value && <img alt="Semnătură" src={value} />
      return edit ? (
        <button aria-label={label} onClick={() => sign(section, i, stamp)}>
          {img || 'Semnează'}
        </button>
      ) : (
        img
      )
    }
    const choice = section === 'stationari' && ['da', 'nu'].includes(key)
    if (daily && !choice && key !== 'data') {
      return (
        <>
          {edit && (
            <textarea
              className="day-text"
              aria-label={label}
              value={value}
              onChange={(e) => edit(section, i, key, e.target.value, stamp)}
            />
          )}
          <div className={edit ? 'print-value day-value' : 'day-text day-value'}>{value}</div>
        </>
      )
    }
    return (
      <>
        {edit &&
          (choice ? (
            <input
              type="checkbox"
              aria-label={label}
              checked={!!value}
              onChange={(e) => edit(section, i, key, e.target.checked ? 'X' : '', stamp)}
            />
          ) : (
            <input aria-label={label} value={value} onChange={(e) => edit(section, i, key, e.target.value)} />
          ))}
        <span className={edit ? 'print-value' : ''}>{value}</span>
      </>
    )
  }
  return (
    <>
      {dates.length > 0 && (
        <div className="day-picker">
          <button
            disabled={position <= 0}
            onClick={() => setDay(dates[position - 1])}
            aria-label="Ziua precedentă"
          >
            ‹
          </button>
          <label>
            Ziua afișată{' '}
            <select value={day} onChange={(e) => setDay(e.target.value)}>
              <option value="">Toată luna</option>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {d.split('-').reverse().join('.')}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={position === count - 1}
            onClick={() => setDay(dates[position + 1])}
            aria-label="Ziua următoare"
          >
            ›
          </button>
          <small>
            Stare, alimentări, ulei, AdBlue, revizii, Parbrizol și staționări. Celelalte rubrici rămân lunare.
          </small>
        </div>
      )}
      <div className="sheet-scroll">
        <div className="route-sheet">
          <h2>FOAIE DE PARCURS</h2>
          {day && (
            <p>
              Rubrici zilnice pentru {day.split('-').reverse().join('.')} · Traseele, reparațiile, lichidul de
              parbriz și totalurile sunt lunare.
            </p>
          )}
          <div className="sheet-info">
            <b>SC BELACRIS SRL</b>
            {info('numar', 'NUMĂR ÎNMATRICULARE')}
            <div>
              {info('data', 'DATA EMITERII', 'date')}
              {info('sofer', 'CONDUCĂTOR AUTO')}
            </div>
          </div>
          {tables(data).map(({ keys, headers, columns, widths, length }) => {
            const visibleRows = indices[keys[0]] ? Math.max(...keys.map((k) => indices[k].length)) : length
            const travel = keys[0] === 'parcurs'
            // Rândul de rezervă există doar în editor până la prima completare.
            const extra =
              travel &&
              edit &&
              Object.values(data.parcurs[length - 1]).some((value) => String(value ?? '').trim() !== '')
            const sum = widths.reduce((a, b) => a + b)
            return (
              <table key={keys.join()} className={travel ? 'routes' : ''}>
                <colgroup>
                  {widths.map((w, i) => (
                    <col key={i} style={{ width: (w * 100) / sum + '%' }} />
                  ))}
                  {travel && <col className="km-sum" />}
                </colgroup>
                <thead>
                  {headers.map((line, i) => (
                    <tr key={i}>
                      {line.map(([title, w, h], j) => (
                        <th key={j} colSpan={w} rowSpan={h}>
                          {title}
                        </th>
                      ))}
                      {travel && !i && (
                        <th className="km-sum" rowSpan={3}>
                          TOTAL KM
                        </th>
                      )}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {Array.from({ length: extra ? length + 1 : visibleRows }, (_, i) => (
                    <tr key={i} className={i === length ? 'new-route' : undefined}>
                      {columns.map((c) => (
                        <td key={c.section + c.key}>{field(c, i)}</td>
                      ))}
                      {travel && (
                        <td className="km-sum">
                          <output>{totalKilometri(data.parcurs[i])}</output>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          })}
        </div>
      </div>
    </>
  )
}
