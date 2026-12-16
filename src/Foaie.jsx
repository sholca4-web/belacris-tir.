import { tables, totalKilometri } from './model'
import './FoaieModel.css'

export default function Foaie({ data, edit, sign, header }) {
  function info(key, label, type = 'text') {
    return (
      <label>
        {label}{' '}
        {header && <input type={type} value={data[key]} onChange={(e) => header(key, e.target.value)} />}
        <span className={header ? 'print-value' : ''}>{data[key]}</span>
      </label>
    )
  }
  function field({ section, key, title }, i) {
    const row = data[section][i] ?? (section === 'parcurs' && edit ? {} : null)
    if (!row) return null
    const value = row[key] ?? ''
    const label = section + ' ' + (i + 1) + ' ' + title
    if (key === 'semnatura') {
      const img = value && <img alt="Semnătură" src={value} />
      return edit ? (
        <button aria-label={label} onClick={() => sign(section, i)}>
          {img || 'Semnează'}
        </button>
      ) : (
        img
      )
    }
    const choice = section === 'stationari' && ['da', 'nu'].includes(key)
    return (
      <>
        {edit &&
          (choice ? (
            <input
              type="checkbox"
              aria-label={label}
              checked={!!value}
              onChange={(e) => edit(section, i, key, e.target.checked ? 'X' : '')}
            />
          ) : (
            <input aria-label={label} value={value} onChange={(e) => edit(section, i, key, e.target.value)} />
          ))}
        <span className={edit ? 'print-value' : ''}>{value}</span>
      </>
    )
  }
  return (
    <div className="sheet-scroll">
      <div className="route-sheet">
        <h2>FOAIE DE PARCURS</h2>
        <div className="sheet-info">
          <b>SC BELACRIS SRL</b>
          {info('numar', 'NUMĂR ÎNMATRICULARE')}
          <div>
            {info('data', 'DATA EMITERII', 'date')}
            {info('sofer', 'CONDUCĂTOR AUTO')}
          </div>
        </div>
        {tables(data).map(({ keys, headers, columns, widths, length }) => {
          const travel = keys[0] === 'parcurs'
          // Rândul de rezervă există doar în editor până la prima completare.
          const extra = travel && edit && Object.values(data.parcurs[length - 1]).some(
            (value) => String(value ?? '').trim() !== '',
          )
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
                {Array.from({ length: extra ? length + 1 : length }, (_, i) => (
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
  )
}
