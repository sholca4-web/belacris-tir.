import { useState } from 'react'
import { db } from './firebase'
import { move } from './move'
import { useFleet } from './fleet'
import { today } from './central'
import { normalize } from './model'
import { departure, filled, summary } from './routes'
import SignModal from './SignModal'
import Foaie from './Foaie'
import { TripTools } from './TripTools'

const issue = (e) => (e.code ? 'Operațiune neconfirmată. Verifică accesul și conexiunea.' : e.message)
export function RemoveSheet({ sheet, review, close }) {
  const [msg, set] = useState('')
  async function remove() {
    if (
      !confirm(
        'Muți în coș foaia ' +
          sheet.ownerName +
          ' · ' +
          sheet.luna +
          ' · ' +
          (sheet.numar || 'fără număr') +
          '? ' +
          (review?.state === 'Aprobată' ? 'Este o foaie aprobată. ' : '') +
          'Va dispărea din rapoarte.',
      )
    )
      return
    set('Se mută…')
    try {
      await move(db, sheet.id, null, { version: sheet.version, state: review?.state })
      close()
    } catch (e) {
      set(issue(e))
    }
  }
  return (
    <div className="ops no-print">
      <button style={{ background: '#9d2933' }} disabled={msg === 'Se mută…'} onClick={remove}>
        Șterge foaia · mută în coș
      </button>{' '}
      <span role="status">{msg}</span>
    </div>
  )
}
export function OwnerTools() {
  const [test, open] = useState(false),
    [expanded, toggle] = useState(false),
    [msg, set] = useState('')
  const trash = useFleet('cosFoi', null, expanded)
  async function restore(r) {
    if (!confirm('Restaurezi foaia ' + r.sheet.ownerName + ' · ' + r.sheet.luna + ' împreună cu starea ei?'))
      return
    set('Se restaurează…')
    try {
      await move(db, r.source, r)
      set('Foaie restaurată.')
    } catch (e) {
      set(issue(e))
    }
  }
  return (
    <section className="ops no-print">
      <div className="opline">
        <strong>Administrator principal</strong>
        <button
          onClick={() => {
            if (!test || confirm('Închizi și ștergi datele de test?')) open(!test)
          }}
        >
          {test ? 'Închide testul' : 'Testează o foaie'}
        </button>
      </div>
      {test && <Sandbox />}
      <details onToggle={(e) => toggle(e.currentTarget.open)}>
        <summary>Coș de gunoi · foi de parcurs</summary>
        <p>Restaurarea păstrează aprobarea inițială și nu suprascrie o foaie nouă din aceeași lună.</p>
        <div role="status">{trash.error || msg}</div>
        {trash.ready && !trash.rows.length && 'Coșul este gol.'}
        {trash.rows.map((r) => (
          <article key={r.id}>
            <b>
              {r.sheet.ownerName} · {r.sheet.luna}
            </b>{' '}
            {r.sheet.numar} · {r.state} · {r.at?.toDate().toLocaleString('ro-RO')}
            <button disabled={msg === 'Se restaurează…'} onClick={() => restore(r)}>
              Restaurează din coș
            </button>
          </article>
        ))}
      </details>
    </section>
  )
}
const sample = () => normalize({ sofer: 'Șofer demonstrativ', numar: 'TEST 01' })
function Sandbox() {
  const [data, set] = useState(sample),
    [old, undo] = useState(null),
    [state, status] = useState('În lucru'),
    [target, sign] = useState(null),
    [key, reset] = useState(0)
  const month = today().slice(0, 7)
  const editable = state === 'În lucru' || state === 'Returnată'
  function change(fn) {
    undo(data)
    set(fn(data))
  }
  function edit(section, i, k, v, day) {
    change((f) => {
      const rows = [...f[section]],
        row = { ...rows[i] }
      if (k === 'data' && section === 'parcurs' && !filled(row) && v !== 'Liber')
        Object.assign(row, departure(rows, i))
      if (day && !row.data) row.data = day
      if (k === 'data' && v === 'Liber') row.liber = true
      else {
        if (k === 'data') delete row.liber
        row[k] = v
      }
      if (section === 'stationari' && v && ['da', 'nu'].includes(k)) row[k === 'da' ? 'nu' : 'da'] = ''
      rows[i] = row
      return { ...f, [section]: rows }
    })
  }
  return (
    <section style={{ border: '2px dashed #ca8125', padding: 10, borderRadius: 12 }}>
      <h3>TEST · Foaie demonstrativă</h3>
      <p>Modificările rămân doar în această pagină. Nu intră în rapoarte și nu trimit notificări.</p>
      <div className="opline">
        <button
          onClick={() => {
            set(sample())
            undo(null)
            status('În lucru')
            reset(key + 1)
          }}
        >
          Resetează testul
        </button>
        {state === 'Trimisă' && (
          <>
            <button onClick={() => status('Aprobată')}>Simulează aprobarea</button>
            <button onClick={() => status('Returnată')}>Simulează returnarea</button>
          </>
        )}
      </div>
      <TripTools
        key={key + '-' + state}
        month={month}
        data={data}
        change={editable ? change : null}
        undo={
          old
            ? () => {
                set(old)
                undo(null)
              }
            : null
        }
        canSend={!summary(data).warnings.length}
        review={{ state }}
        submit={() => status('Trimisă')}
      />
      <Foaie
        key={key}
        month={month}
        data={data}
        edit={editable ? edit : null}
        header={editable ? (k, v) => change((f) => ({ ...f, [k]: v })) : null}
        sign={(section, i, day) => sign({ section, i, day })}
      />
      {target && (
        <SignModal
          onClose={() => sign(null)}
          onSave={(v) => {
            edit(target.section, target.i, 'semnatura', v, target.day)
            sign(null)
          }}
        />
      )}
    </section>
  )
}
