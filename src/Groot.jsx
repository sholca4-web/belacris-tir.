import { ask, digest } from './groot2'
import { openFile } from './central'
import { useRef, useMemo } from 'react'

import { useEffect, useState } from 'react'
import { topics } from './groot'
import './Groot.css'

function Icon({ path }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  )
}
export default function Groot({ day, ...data }) {
  return (
    <div className="groot no-print">
      <Local data={data} day={day} />
    </div>
  )
}
function Local({ day, data }) {
  const launcher = useRef(null)
  const panel = useRef(null)
  const opened = useRef(false)
  const [month, choose] = useState(day.slice(0, 7)),
    [query, type] = useState(''),
    [history, record] = useState([]),
    [favorites, save] = useState([]),
    [mini, hide] = useState(true),
    [wide, expand] = useState(false),
    [error, fail] = useState('')
  const log = useRef(null)
  const priorities = useMemo(() => (mini ? [] : digest({ ...data, day })), [mini, data, day])
  useEffect(() => {
    if (log.current) log.current.scrollTop = history.length ? log.current.scrollHeight : 0
  }, [history, mini])
  useEffect(() => {
    if (mini) {
      if (opened.current) launcher.current?.focus({ preventScroll: true })
      return
    }
    opened.current = true
    panel.current?.focus({ preventScroll: true })
    const escape = (e) => {
      if (e.key === 'Escape') hide(true)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [mini])
  function send(question, fresh = false) {
    if (!question.trim()) return
    const result = ask(question, { ...data, day, month }, fresh ? {} : history.at(-1)?.ctx)
    record([...history.slice(-29), { ...result, question }])
    type('')
    fail('')
  }
  const first = data.sheets.find((s) => s.ownerName)
  const suggestions = [
    'Clasament km',
    first && 'Câți km a făcut ' + first.ownerName + ' săptămâna aceasta?',
    first?.numar && 'Istoric ' + first.numar,
    ...topics.filter((t) => data.users || t !== 'Șoferi fără foi'),
  ].filter(Boolean)
  async function download(r, pdf) {
    try {
      const rows = [
        [r.question],
        ...r.lines.map((l) => [l]),
        ...(r.table || []),
        ...(r.sheets || []).map((s) => [s.luna, s.ownerName, s.numar]),
      ]
      if (pdf) {
        const w = window.open('', '_blank')
        if (!w) throw Error()
        w.opener = null
        w.document.title = 'BELACRIS · Groot'
        const t = w.document.createElement('table')
        t.style = 'font:14px sans-serif;border-collapse:collapse;width:100%'
        for (const row of rows) {
          const tr = t.insertRow()
          for (const val of row) {
            const cell = tr.insertCell()
            cell.textContent = val ?? ''
            cell.style = 'border:1px solid #ccc;padding:8px'
            if (row.length === 1) cell.colSpan = 4
          }
        }
        w.document.body.append(t)
        w.print()
      } else {
        const { default: write } = await import('write-excel-file/browser')
        await write(rows.map((row) => row.map((v) => v ?? ''))).toFile('BELACRIS-Groot.xlsx')
      }
    } catch {
      fail('Export indisponibil. Verifică permisiunile browserului.')
    }
  }
  if (mini)
    return (
      <button
        ref={launcher}
        type="button"
        className="g-float"
        aria-label="Deschide Groot"
        title="Deschide Groot"
        onClick={() => hide(false)}
      >
        <span className="g-face">
          <img src="/groot.svg" alt="" />
        </span>
      </button>
    )
  return (
    <div
      ref={panel}
      tabIndex={-1}
      className={'g-panel' + (wide ? ' g-wide' : '')}
      role="region"
      aria-label="Conversație Groot"
    >
      <div className="g-head">
        <span className="g-face">
          <img src="/groot.svg" alt="" />
        </span>
        <div>
          <strong>Groot</strong>
          <small>Asistent local · doar citire</small>
        </div>
        <button
          aria-label={wide ? 'Restrânge' : 'Extinde'}
          title={wide ? 'Restrânge' : 'Extinde'}
          onClick={() => expand(!wide)}
        >
          <Icon path={wide ? 'M3 9h6V3m12 12h-6v6M9 9L3 3m12 12 6 6' : 'M14 4h6v6M4 14v6h6M20 4 4 20'} />
        </button>
        <button aria-label="Minimizează" title="Minimizează" onClick={() => hide(true)}>
          <Icon path="M6 9l6 6 6-6" />
        </button>
      </div>
      <div ref={log} className="g-log" aria-live="polite">
        {!history.length && (
          <div className="g-welcome">
            <strong>Cu ce te pot ajuta?</strong>
            <p>Alege o analiză sau întreabă-mă despre un șofer.</p>
            <div>
              {['Clasament km', 'Raport lunar', 'Ce documente expiră?', 'Defecțiuni urgente'].map((q, i) => (
                <button key={q} onClick={() => send(q, true)}>
                  <span>
                    <Icon
                      path={
                        [
                          'M5 19v-5m7 5V5m7 14V9',
                          'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
                          'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v5l3 2',
                          'M12 3 2 20h20zM12 9v4m0 3v.2',
                        ][i]
                      }
                    />
                  </span>
                  {['Clasament km', 'Raport lunar', 'Documente', 'Urgențe'][i]}
                </button>
              ))}
            </div>
          </div>
        )}
        {!history.length && (
          <div className="g-stats">
            {priorities.slice(0, 3).map((x) => (
              <div key={x}>{x}</div>
            ))}
          </div>
        )}
        <details>
          <summary>Toate prioritățile · {day}</summary>
          {priorities.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </details>
        {history.map((r, i) => (
          <article key={i}>
            <p className="g-question">{r.question}</p>
            <div className="groot-output">
              {r.lines.map((l, j) => (
                <p key={j}>{l}</p>
              ))}
              {r.table && (
                <table>
                  <thead>
                    <tr>
                      {r.table[0].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.table.slice(1).map((row, j) => (
                      <tr key={j}>
                        {row.map((v, k) => (
                          <td key={k}>
                            {v}
                            {k === 1 && typeof v === 'number' && (
                              <meter
                                min="0"
                                max={Math.max(1, ...r.table.slice(1).map((t) => Number(t[1]) || 0))}
                                value={v}
                              />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="opline">
                {r.sheets?.map((s) => (
                  <button key={s.id} onClick={() => data.onSheet(s.id, r.date)}>
                    Fișă · {s.ownerName} · {s.luna} · {s.numar}
                  </button>
                ))}
                {r.docs?.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={() => openFile(doc).catch(() => fail('Document indisponibil.'))}
                  >
                    {doc.category} · {doc.plate}
                  </button>
                ))}
                <button onClick={() => download(r, false)}>Excel</button>
                <button onClick={() => download(r, true)}>Tipărire / PDF</button>
                <button
                  onClick={() =>
                    save(
                      favorites.includes(r.question)
                        ? favorites.filter((f) => f !== r.question)
                        : [...favorites, r.question],
                    )
                  }
                >
                  {favorites.includes(r.question) ? '★ Elimină' : '☆ Favorit'}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {error && <span role="alert">{error}</span>}
      <div className="g-scroll">
        {favorites.map((t) => (
          <button key={t} onClick={() => send(t)}>
            ★ {t}
          </button>
        ))}
        {suggestions
          .filter(
            (t) => history.length || !['Clasament km', 'Raport lunar', 'Defecțiuni urgente'].includes(t),
          )
          .map((t) => (
            <button key={t} onClick={() => send(t, true)}>
              {t}
            </button>
          ))}
      </div>
      <details className="g-tools">
        <summary>Opțiuni · {month}</summary>
        <div className="opline">
          <input
            type="month"
            aria-label="Luna analizată"
            value={month}
            onChange={(e) => {
              if (e.target.value) {
                choose(e.target.value)
                record([])
              }
            }}
          />
          {!data.costs?.ready && (
            <button
              onClick={() => {
                const el = document.querySelector('details.finance')
                if (el) el.open = true
              }}
            >
              Deschide rapoartele financiare
            </button>
          )}
          <button
            onClick={() => {
              record([])
              save([])
              type('')
              fail('')
            }}
          >
            Șterge conversația
          </button>
        </div>
      </details>{' '}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(query)
        }}
      >
        <label>
          <input
            aria-label="Întreabă Groot"
            required
            maxLength={200}
            value={query}
            onChange={(e) => type(e.target.value)}
            placeholder="Întreabă Groot…"
            autoComplete="off"
          />
        </label>
        <button aria-label="Trimite întrebarea" disabled={!query.trim()}>
          <Icon path="M12 20V4m-7 7 7-7 7 7" />
        </button>
      </form>
    </div>
  )
}
