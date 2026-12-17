import { useState, useEffect } from 'react'
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  addDoc,
  updateDoc,
  runTransaction,
  orderBy,
  limit,
} from 'firebase/firestore'
import { db, auth } from './firebase'
import { useFleet } from './fleet'
import { photo } from './central'
import { cleanPlate, plates, today, publishDoc, openFile, download, assign } from './central'
import { summary } from './routes'
import { normalize } from './model'
import './Hub.css'
const fmt = (n) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
const date = (r) => r.at?.toDate()?.toLocaleString('ro-RO') || 'În curs'
const due = (r) => !r.archived && r.expiry && Date.parse(r.expiry) - Date.parse(today()) <= 30 * 86400000
function useLive(path, plate) {
  const [rows, set] = useState([])
  useEffect(() => {
    const c = collection(db, path)
    return onSnapshot(
      plate ? query(c, where('plate', '==', plate)) : query(c, orderBy('at', 'desc'), limit(25)),
      { includeMetadataChanges: true },
      (snap) => {
        if (!snap.metadata.fromCache) set(snap.docs.map((d) => ({ ...d.data(), id: d.id })))
      },
      () => set(null),
    )
  }, [path, plate])
  return rows
}
function Docs({ plate, principal, driver }) {
  const rows = useLive('acteFlota', plate)
  const [msg, set] = useState('')
  async function add(e) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form)
    if (!f.get('category').trim()) return
    set('Se salvează…')
    try {
      await publishDoc(plate, f.get('category').trim(), f.get('expiry'), f.get('file'))
      form.reset()
      set('Salvat')
    } catch (err) {
      set(err.code ? 'Verifică accesul și conexiunea.' : err.message)
    }
  }
  return (
    <div>
      {(driver || principal) && (
        <details>
          <summary>Adaugă document comun</summary>
          <p>Vizibil administratorilor și șoferului alocat. Nu încărca acte personale.</p>
          <form onSubmit={add}>
            <label>
              Document
              <input name="category" placeholder="RCA, ITP…" required maxLength={70} />
            </label>
            <label>
              Expiră la
              <input type="date" name="expiry" />
            </label>
            <label>
              Fișier opțional
              <input type="file" name="file" accept="image/jpeg,image/png,application/pdf" />
            </label>
            <button disabled={msg === 'Se salvează…'}>Salvează document</button>
          </form>
        </details>
      )}
      {rows === null
        ? 'Acces indisponibil'
        : rows
            .filter((r) => !r.archived)
            .map((r) => (
              <article key={r.id}>
                <b>{r.category}</b> {r.expiry}{' '}
                {due(r) && <mark>{r.expiry < today() ? 'Expirat' : 'Verifică termenul'}</mark>}
                {r.file && (
                  <button onClick={() => openFile(r).catch(() => set('Descărcare indisponibilă.'))}>
                    Descarcă
                  </button>
                )}
                {principal && (
                  <button
                    onClick={() =>
                      confirm('Arhivezi documentul?') &&
                      updateDoc(doc(db, 'acteFlota', r.id), { archived: true }).catch(() =>
                        set('Arhivare nereușită'),
                      )
                    }
                  >
                    Arhivează
                  </button>
                )}
              </article>
            ))}
      <span role="status">{msg}</span>
    </div>
  )
}
export function Hub({
  uid,
  principal,
  users = [],
  assignments = [],
  issues = [],
  sheets = [],
  waiting,
  month,
  km,
}) {
  const vehicles = useFleet('vehicule', uid)
  const [msg, set] = useState('')
  const states = ['Disponibil', 'În cursă', 'Service', 'Indisponibil']
  const list = vehicles.rows
  const owner = (id) => users.find((u) => u.id === id)?.name || (id ? 'Alocat' : 'Nealocat')
  const missing = assignments.filter((a) =>
    plates(a).some((id) => !list.some((v) => v.id === id && v.uid === a.id)),
  )
  async function add(e) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form),
      id = cleanPlate(f.get('plate'))
    if (!/^[A-Z0-9]{2,20}$/.test(id)) return set('Verifică numărul.')
    try {
      await runTransaction(db, async (t) => {
        const ref = doc(db, 'vehicule', id)
        if ((await t.get(ref)).exists()) throw Error('Există deja.')
        t.set(ref, { type: f.get('type'), state: 'Disponibil', uid: '', at: serverTimestamp() })
      })
      form.reset()
      set('Vehicul adăugat.')
    } catch (err) {
      set(err.code ? 'Înregistrare nereușită.' : err.message)
    }
  }
  return (
    <section className="ops no-print hub">
      {!uid && <Dashboard {...{ list, users, assignments, issues, sheets, waiting, principal }} />}
      <details open={!!uid}>
        <summary>Registrul flotei · {list.length} vehicule</summary>
        {principal && (
          <>
            <form onSubmit={add}>
              <label>
                Număr de înmatriculare
                <input name="plate" required placeholder="AB 12 ABC" />
              </label>
              <label>
                Tip
                <select name="type">
                  <option>TIR</option>
                  <option>Remorcă</option>
                </select>
              </label>
              <button>Adaugă vehicul</button>
            </form>
            {missing.map((a) => (
              <p key={a.id}>
                {owner(a.id)} · {plates(a).join(', ')}{' '}
                <button onClick={() => assign(a.id, a.truck, a.trailers).catch((e) => set(e.message))}>
                  Confirmă alocarea existentă
                </button>
              </p>
            ))}
          </>
        )}
        {vehicles.error ||
          (!list.length &&
            'Nu există vehicule înregistrate. Alocările vechi trebuie confirmate de administrator.')}
        {list.map((v) => (
          <article key={v.id}>
            <div>
              <strong>
                {v.type} · {v.id}
              </strong>{' '}
              {uid ? '' : owner(v.uid)}
              {principal ? (
                <select
                  aria-label={'Stare ' + v.id}
                  value={v.state}
                  onChange={(e) =>
                    updateDoc(doc(db, 'vehicule', v.id), { state: e.target.value }).catch(() =>
                      set('Starea nu a fost salvată.'),
                    )
                  }
                >
                  {states.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ) : (
                ' · ' + v.state
              )}
              <Docs plate={v.id} driver={!!uid} principal={principal} />
            </div>
          </article>
        ))}
        <p role="status">{msg}</p>
      </details>
      <Expenses {...{ uid, principal, list, month, km, sheets }} />
    </section>
  )
}
function Dashboard({ list, users, assignments, issues, sheets, waiting, principal }) {
  const docs = useFleet('acteFlota')
  const current = today().slice(0, 7)
  const active = users.filter((u) => u.active && u.role === 'sofer')
  const now = sheets.filter((s) => s.luna === current)
  const missing = active.filter(
    (u) => !now.some((s) => s.ownerUid === u.id && s.continut?.parcurs?.some((r) => r.data)),
  )
  const free = active.filter((u) => !assignments.some((a) => a.id === u.id && a.truck))
  const recent = [
    ...issues.map((i) => ({ at: i.at, label: i.plate + ' · ' + i.state })),
    ...assignments.map((a) => ({ at: a.at, label: 'Alocare · ' + (a.truck || 'retrasă') })),
    ...docs.rows.map((d) => ({ at: d.at, label: d.plate + ' · ' + d.category })),
  ].sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0))
  const urgent = issues.filter((r) => r.priority === 'Urgentă' && r.state !== 'Rezolvată')
  const alerts = docs.rows.filter(due)
  return (
    <>
      <h3>Activitate · {current}</h3>
      {docs.error && <p role="alert">{docs.error}</p>}
      <div className="pulse">
        {[
          ['În cursă', list.filter((v) => v.state === 'În cursă').length],
          [
            'Service / indisponibil',
            list.filter((v) => ['Service', 'Indisponibil'].includes(v.state)).length,
          ],
          ['Km luna aceasta', fmt(now.reduce((n, s) => n + summary(normalize(s.continut)).total, 0))],
          ['De aprobat', waiting],
          ['Urgențe', urgent.length],
          ['Termene ≤ 30 zile', alerts.length],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {principal && (
        <>
          <p>Fără camion · {free.map((u) => u.name).join(', ') || '—'}</p>
          <p>Fără zile înregistrate · {missing.map((u) => u.name).join(', ') || '—'}</p>
        </>
      )}
      {alerts.map((r) => (
        <p key={r.id}>
          <mark>
            {r.plate} · {r.category} · {r.expiry}
          </mark>
        </p>
      ))}
      {urgent.map((r) => (
        <p key={r.id}>
          Urgent · {r.plate} · {r.problem}
        </p>
      ))}
      <details>
        <summary>Activitate recentă</summary>
        {recent.slice(0, 8).map((r, i) => (
          <p key={i}>
            {date(r)} · {r.label}
          </p>
        ))}
      </details>
    </>
  )
}
function Expenses({ uid, principal, list, month, km, sheets }) {
  const [expanded, expand] = useState(false)
  const exp = useFleet('costuri', uid, expanded)
  const [period, choose] = useState(month || today().slice(0, 7)),
    [msg, set] = useState('')
  const rows = exp.rows.filter((r) => !r.archived && r.date.startsWith(period))
  async function save(e) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form)
    const fuel = f.get('category') === 'Motorină',
      litres = fuel ? Number(f.get('litres')) : 0,
      price = fuel ? Number(f.get('price')) : 0
    const amount = fuel ? Math.round(litres * price * 100) / 100 : Number(f.get('amount'))
    if (!(amount > 0) || (fuel && !(litres > 0 && price > 0)))
      return set('Completează litrii și prețul pentru motorină sau suma pentru celelalte categorii.')
    set('Se salvează…')
    try {
      await addDoc(collection(db, 'costuri'), {
        uid: auth.currentUser.uid,
        plate: f.get('plate'),
        category: f.get('category'),
        currency: f.get('currency'),
        date: f.get('date'),
        amount,
        litres,
        price,
        photo: await photo(f.get('photo')),
        at: serverTimestamp(),
      })
      choose(f.get('date').slice(0, 7))
      form.reset()
      set('Salvat')
    } catch (err) {
      set(err.code ? 'Verifică alocarea și conexiunea.' : err.message)
    }
  }
  async function excel() {
    try {
      const { default: write } = await import('write-excel-file/browser')
      await write([
        ['Data', 'Vehicul', 'Categorie', 'Litri', 'Preț/l', 'Total', 'Valută'],
        ...rows.map((r) => [r.date, r.plate, r.category, r.litres, r.price, r.amount, r.currency]),
      ]).toFile('Cheltuieli-' + period + '.xlsx')
    } catch {
      set('Exportul a eșuat. Verifică internetul.')
    }
  }
  return (
    <details onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>Cheltuieli · {period}</summary>
      {(uid || principal) && !!list.length && (
        <form onSubmit={save}>
          <label>
            Vehicul
            <select name="plate">
              {list.map((v) => (
                <option key={v.id}>{v.id}</option>
              ))}
            </select>
          </label>
          <label>
            Data
            <input name="date" type="date" required defaultValue={today()} />
          </label>
          <label>
            Categorie
            <select name="category">
              {['Motorină', 'AdBlue', 'Parcare', 'Taxe de drum', 'Reparații', 'Altele'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Litri motorină
            <input name="litres" type="number" step=".001" min="0" />
          </label>
          <label>
            Preț / litru
            <input name="price" type="number" step=".0001" min="0" />
          </label>
          <label>
            Sumă alte costuri
            <input name="amount" type="number" min="0" step=".01" />
          </label>
          <label>
            Monedă
            <select name="currency">
              <option>RON</option>
              <option>EUR</option>
            </select>
          </label>
          <label>
            Fotografie bon
            <input type="file" name="photo" accept="image/*" />
          </label>
          <button disabled={msg === 'Se salvează…'}>Adaugă cheltuiala</button>
        </form>
      )}
      <span role="status">{exp.error || msg}</span>
      <div className="opline">
        <label>
          Luna raportului
          <input type="month" value={period} onChange={(e) => e.target.value && choose(e.target.value)} />
        </label>
        {principal && (
          <button disabled={!rows.length} onClick={excel}>
            Export Excel
          </button>
        )}
      </div>
      {[...new Set(rows.map((r) => r.plate))].map((p) => {
        const group = rows.filter((r) => r.plate === p)
        const distance = uid
          ? month === period && cleanPlate(km.numar) === p
            ? summary(km).total
            : 0
          : sheets
              .filter((s) => s.luna === period && cleanPlate(s.numar) === p)
              .reduce((n, s) => n + summary(normalize(s.continut)).total, 0)
        const litres = group.reduce((n, r) => n + r.litres, 0)
        return (
          <div key={p}>
            <strong>{p}</strong> · {fmt(distance)} km{' '}
            {distance > 0 && litres > 0
              ? ' · estimat din alimentări ' + fmt((litres * 100) / distance) + ' l/100 km'
              : ''}
            {['RON', 'EUR'].map((c) => {
              const total = group.reduce((n, r) => n + (r.currency === c ? r.amount : 0), 0)
              return (
                total > 0 && (
                  <p key={c}>
                    {fmt(total)} {c} {distance > 0 && ' · ' + fmt(total / distance) + ' ' + c + '/km'}
                  </p>
                )
              )
            })}
          </div>
        )
      })}
      {rows.map((r) => (
        <article key={r.id}>
          {r.date} · {r.plate} · {r.category} · {fmt(r.amount)} {r.currency}{' '}
          {r.photo && (
            <a href={r.photo} download="bon.jpg">
              Bon foto
            </a>
          )}
          {principal && (
            <button
              onClick={() =>
                confirm('Excluzi această cheltuială din raport?') &&
                updateDoc(doc(db, 'costuri', r.id), { archived: true }).catch(() =>
                  set('Modificare nereușită'),
                )
              }
            >
              Exclude
            </button>
          )}
        </article>
      ))}
    </details>
  )
}
export function Versions({ id, restore, data }) {
  const [open, toggle] = useState(false)
  return (
    <details className="ops no-print" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Istoric și copie de siguranță</summary>
      <button
        onClick={() =>
          download(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'Foaie-' + id + '.json')
        }
      >
        Descarcă foaia JSON
      </button>
      {open && <HistoryList key={id} id={id} restore={restore} />}
    </details>
  )
}
function HistoryList({ id, restore }) {
  const rows = useLive('foiParcurs/' + id + '/versiuni')
  return !rows
    ? 'Istoric indisponibil'
    : !rows.length
      ? 'Nicio versiune anterioară.'
      : rows.map((r) => (
          <article key={r.id}>
            {date(r)} · {r.sheet.numar} · {summary(normalize(r.sheet.continut)).total} km
            <button
              onClick={() =>
                download(
                  new Blob([JSON.stringify(r.sheet)], { type: 'application/json' }),
                  'Versiune-' + r.id + '.json',
                )
              }
            >
              Descarcă
            </button>
            {restore && (
              <button
                onClick={() =>
                  confirm('Înlocuiești foaia curentă cu această versiune?') &&
                  restore(normalize(r.sheet.continut))
                }
              >
                Restaurează
              </button>
            )}
          </article>
        ))
}
