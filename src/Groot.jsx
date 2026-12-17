import { ask, digest } from './groot2'
import { openFile } from './central'
import { useRef, useMemo } from 'react'
import GrootAvatar from './GrootAvatar'
import { useEffect, useState } from 'react'
import { topics } from './groot'
import './Groot.css'

export default function Groot({ day, ...data }) {
  const [mode, set] = useState('off')
  function stop() {
    set('off')
  }
  return (
    <section className="ops no-print groot" aria-label="Groot">
      <div className="opline">
        <GrootAvatar />
        <strong>Groot</strong>
        <small>{mode === 'on' ? 'Activ · doar citire' : 'Oprit'}</small>
        {mode === 'off' ? (
          <button onClick={() => set('confirm')}>Configurează Groot</button>
        ) : (
          <button onClick={stop}>{mode === 'on' ? 'Oprește Groot' : 'Renunță'}</button>
        )}
      </div>
      {mode === 'confirm' && <Confirm start={() => set('on')} />}
      {mode === 'on' && <Local day={day} data={data} setMode={set} />}
    </section>
  )
}
function Confirm({ start }) {
  const [code, type] = useState('')
  return (
    <>
      <p>
        Analize locale pe baza unor reguli. Fără căutări web, servicii AI externe sau modificări în cont.
        Activ doar în acest panou, până la reîncărcare sau după 10 minute fără activitate.
      </p>
      <div className="opline">
        <label>
          Scrie GROOT pentru confirmare
          <input autoComplete="off" spellCheck={false} value={code} onChange={(e) => type(e.target.value)} />
        </label>
        <button disabled={code !== 'GROOT'} onClick={start}>
          Activează temporar
        </button>
      </div>
    </>
  )
}
function Local({ day, data, setMode }) {
  const [month, choose] = useState(day.slice(0, 7)),
    [query, type] = useState(''),
    [history, record] = useState([]),
    [favorites, save] = useState([]),
    [mini, hide] = useState(false),
    [wide, expand] = useState(false),
    [error, fail] = useState('')
  const log = useRef(null)
  const priorities = useMemo(() => digest({ ...data, day }), [data, day])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [history, mini])
  useEffect(() => {
    let timer, until
    const stop = () => setMode('off')
    function reset() {
      if (until && Date.now() >= until) return stop()
      clearTimeout(timer)
      until = Date.now() + 600000
      timer = setTimeout(stop, 600000)
    }
    function check() {
      if (Date.now() >= until) stop()
    }
    reset()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pagehide', stop)
    const el = document.querySelector('.groot')
    el?.addEventListener('pointerdown', reset)
    el?.addEventListener('keydown', reset)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pagehide', stop)
      el?.removeEventListener('pointerdown', reset)
      el?.removeEventListener('keydown', reset)
    }
  }, [setMode])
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
      <button className="g-float" onClick={() => hide(false)}>
        <img width="34" src="/groot.svg" alt="" /> Reia Groot
      </button>
    )
  return (
    <div className={'g-panel' + (wide ? ' g-wide' : '')} role="region" aria-label="Conversație Groot">
      <div className="opline">
        <strong>Groot</strong>
        <button onClick={() => expand(!wide)}>{wide ? 'Restrânge' : 'Extinde'}</button>
        <button onClick={() => hide(true)}>Minimizează</button>
        <button onClick={() => setMode('off')}>Oprește</button>
      </div>
      <div ref={log} className="g-log" aria-live="polite">
        <details open={!history.length}>
          <summary>Priorități · {day}</summary>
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
        {suggestions.map((t) => (
          <button key={t} onClick={() => send(t, true)}>
            {t}
          </button>
        ))}
      </div>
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
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(query)
        }}
      >
        <label>
          Întreabă Groot
          <input
            required
            maxLength={200}
            value={query}
            onChange={(e) => type(e.target.value)}
            placeholder="Fișa lui … din 15 decembrie"
            autoComplete="off"
          />
        </label>
        <button>Analizează</button>
      </form>
    </div>
  )
}
