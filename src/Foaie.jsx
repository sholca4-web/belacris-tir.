import { Calendar } from './Calendar'
import SheetView from './SheetView'
import { useEffect, useState } from 'react'
import { dailySections, dayIndices, dateLabel } from './model'
import { tables, totalKilometri, routeRows, routeHeading } from './model'
import './FoaieModel.css'

export default function Foaie({ data, edit, sign, header, month, initialDay = '' }) {
  const [picker, setPicker] = useState(null)
  const [day, setDay] = useState(initialDay)
  const [firstRows] = useState(data.parcurs)
  useEffect(() => {
    if (!initialDay) return
    const index = dayIndices(firstRows, initialDay)[0]
    if (!firstRows[index]?.data) return
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector('[data-route="' + index + '"]')
      row?.scrollIntoView({ block: 'center', inline: 'nearest' })
      row?.animate([{ background: '#f3ce56' }, { background: 'transparent' }], 1800)
    })
    return () => cancelAnimationFrame(frame)
  }, [initialDay, firstRows])
  const [year, number] = (month || '').split('-')
  const count = new Date(+year, +number, 0).getDate()
  const dates = Array.from({ length: count }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'))
  const indices = day ? Object.fromEntries(dailySections.map((k) => [k, dayIndices(data[k], day)])) : {}
  const position = dates.indexOf(day)

  function choose(value) {
    edit(picker.section, picker.i, 'data', value, picker.stamp)
    setPicker(null)
  }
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

    const row = data[section][i] ?? ((section === 'parcurs' || stamp) && edit ? {} : null)
    if (!row) return null
    const value = row[key] ?? ''
    const label = section + ' ' + (visible + 1) + ' ' + title
    if (key === 'data') {
      const shown = dateLabel(row, stamp)
      if (!edit) return shown
      return (
        <>
          <button
            type="button"
            className="date-button"
            aria-label={label}
            aria-haspopup="dialog"
            title={
              row.liber && row.data
                ? 'Liber · ' + dateLabel({ data: row.data })
                : shown || 'Alege data sau Liber'
            }
            onClick={() => setPicker({ section, i, stamp, shown })}
          >
            {shown || 'Data ▾'}
          </button>
          <span className="print-value">{shown}</span>
        </>
      )
    }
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
          {section === 'parbrizol' && key === 'int' && !day && row.data && <small>{row.data}</small>}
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
      {picker && (
        <dialog
          className="date-dialog"
          aria-label="Alege data sau Liber"
          ref={(node) => {
            if (node && !node.open) node.showModal()
          }}
          onCancel={() => setPicker(null)}
        >
          <h3>Alege data sau Liber</h3>
          <p>
            {new Date(+year, +number - 1, 1).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' })}
          </p>
          <div className="date-grid">
            {['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {dates.map((d, i) => (
              <button
                type="button"
                key={d}
                aria-label={dateLabel({ data: d })}
                aria-pressed={picker.shown === dateLabel({ data: d })}
                style={
                  i === 0
                    ? { gridColumnStart: ((new Date(+year, +number - 1, 1).getDay() + 6) % 7) + 1 }
                    : undefined
                }
                onClick={() => {
                  choose(d)
                  if (picker.stamp) setDay(d)
                }}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="date-actions">
            <button type="button" onClick={() => choose('Liber')}>
              Liber
            </button>
            {!picker.stamp && (
              <button type="button" onClick={() => choose('')}>
                Șterge
              </button>
            )}
            <button type="button" onClick={() => setPicker(null)}>
              Anulează
            </button>
          </div>
        </dialog>
      )}
      <Calendar {...{ day, setDay, dates, data, edit }} />
      <SheetView
        navigation={
          dates.length > 0 && (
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
                Stare, alimentări, ulei, AdBlue, revizii, Parbrizol și staționări. Celelalte rubrici rămân
                lunare.
              </small>
            </div>
          )
        }
      >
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
              </colgroup>
              <thead>
                {headers.map((line, i) => (
                  <tr key={i}>
                    {line.map(([title, w, h], j) => (
                      <th key={j} colSpan={w} rowSpan={h}>
                        {travel && title === 'SEMNĂTURĂ' ? (
                          <span className="vertical-sign">{title}</span>
                        ) : travel ? (
                          routeHeading(title)
                        ) : (
                          title
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              {travel ? (
                Array.from({ length: length + (extra ? 1 : 0) }, (_, i) => {
                  const row = data.parcurs[i]
                  const total = totalKilometri(row)
                  return (
                    <tbody key={i} data-route={i} className={i === length ? 'new-route' : undefined}>
                      {routeRows(columns, row).map((line, n) => (
                        <tr key={n}>
                          {line.map((c) => (
                            <td
                              key={c.key}
                              rowSpan={c.rowSpan}
                              colSpan={c.span}
                              className={c.span ? 'route-subtotal' : undefined}
                            >
                              {c.span ? (
                                <output
                                  aria-label={c.title + ' · traseul ' + (i + 1)}
                                  title={total ? 'Total traseu: ' + total + ' km' : undefined}
                                >
                                  {c.subtotal}
                                </output>
                              ) : (
                                field(c, i)
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  )
                })
              ) : (
                <tbody>
                  {Array.from({ length: visibleRows }, (_, i) => (
                    <tr key={i}>
                      {columns.map((c) => (
                        <td key={c.section + c.key}>{field(c, i)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          )
        })}
      </SheetView>
    </>
  )
}
