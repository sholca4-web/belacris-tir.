import GrootAvatar from './GrootAvatar'
import { useEffect, useState } from 'react'
import { answer, topics } from './groot'
import './Groot.css'

export default function Groot({ day, ...data }) {
  const [mode, set] = useState('off')
  function stop() {
    set('off')
  }
  return (
    <section className="ops no-print groot" aria-label="Groot">
      <div className="opline">
        <GrootAvatar owner={!!data.users} />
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
    [question, ask] = useState('')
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
  return (
    <>
      <p>
        Doar datele BELACRIS deja încărcate. Întrebările rămân în această pagină. Termenele și urgențele sunt
        calculate pentru azi.
      </p>
      <div className="opline">
        {topics
          .filter((t) => data.users || t !== 'Șoferi fără foi')
          .map((t) => (
            <button key={t} aria-pressed={t === question} onClick={() => ask(t)}>
              {t}
            </button>
          ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ask(query.trim())
        }}
      >
        <label>
          Luna analizată
          <input type="month" value={month} onChange={(e) => choose(e.target.value)} />
        </label>
        <label>
          Întreabă Groot
          <input
            value={query}
            onChange={(e) => type(e.target.value)}
            required
            maxLength={200}
            placeholder="Ce documente expiră?"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <button>Analizează</button>
      </form>
      {question && (
        <div className="groot-output" role="status">
          <strong>{question}</strong>
          {answer(question, { ...data, day, month }).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}
    </>
  )
}
