import { AdminBar } from './MobileNav'
import { OwnerTools, RemoveSheet } from './OwnerTools'
import { Hub } from './Hub'
import { Archive, Versions } from './Archive'
import { News } from './News'
import { Reports } from './Reports'
import { download } from './central'
import { Distribute } from './Mobile'
import { Accounts, Access } from './Accounts'
import { useFleet, locked } from './fleet'
import { Assignment, Review, Issues, History } from './Operations'
import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'
import './Soferi.css'
import './FoaieModel.css'
import { exportFoaieWord } from './ExportWord'

import Foaie from './Foaie'
import { normalize, totalKilometri } from './model'
const EMPTY = '—'

export default function Soferi({ principal }) {
  const [users, setUsers] = useState([])
  const [foi, setFoi] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [focusDate, focus] = useState('')
  const [exportError, setExportError] = useState('')
  const [exporting, setExporting] = useState(false)
  async function downloadWord(sheet) {
    if (exporting) return
    setExportError('')
    setExporting(true)
    try {
      await exportFoaieWord(sheet)
    } catch (error) {
      console.error(error)
      setExportError('Exportul Word a eșuat: ' + error.message)
    } finally {
      setExporting(false)
    }
  }
  const [errors, setErrors] = useState({})
  const [loaded, setLoaded] = useState({ users: false, foi: false })
  useEffect(() => {
    const stopUsers = !principal
      ? () => {}
      : onSnapshot(
          collection(db, 'users'),
          (snap) => {
            setUsers(snap.docs.map((d) => ({ ...d.data(), id: d.id })))
            setLoaded((s) => ({ ...s, users: true }))
            setErrors((e) => ({ ...e, users: '' }))
          },
          (err) => {
            setErrors((e) => ({ ...e, users: err.code }))
            setLoaded((s) => ({ ...s, users: true }))
          },
        )
    const stopFoi = onSnapshot(
      collection(db, 'foiParcurs'),
      (snap) => {
        setFoi(snap.docs.map((d) => ({ ...d.data(), id: d.id })))
        setLoaded((s) => ({ ...s, foi: true }))
        setErrors((e) => ({ ...e, foi: '' }))
      },
      (err) => {
        setErrors((e) => ({ ...e, foi: err.code }))
        setLoaded((s) => ({ ...s, foi: true }))
      },
    )
    return () => {
      stopUsers()
      stopFoi()
    }
  }, [principal])
  const assignments = useFleet('alocariV2')
  const reviews = useFleet('validariV2')
  const issues = useFleet('incidenteV2')
  const reviewMap = new Map(reviews.rows.map((r) => [r.id, r]))
  const sheets = new Map(foi.map((f) => [f.id, f]))
  for (const r of reviews.rows) if (locked(r)) sheets.set(r.id, { ...r.sheet, id: r.id })
  const selected = sheets.get(selectedId)
  const [people, setPeople] = useState(false)
  const [finance, setFinance] = useState(false)
  const reporting = finance && !selected && !people && loaded.foi && !errors.foi
  const costs = useFleet('costuri', null, reporting)
  const [pending, setPending] = useState(false)
  const waiting = reviews.rows.filter((r) => r.state === 'Trimisă').length
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState('')

  const clean = (v) =>
    String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[\s-]/g, '')
  const search = clean(query)
  const months = [...new Set(foi.map((f) => f.luna).filter(Boolean))].sort().reverse()
  const matching = [...sheets.values()]
    .filter((f) => !pending || reviewMap.get(f.id)?.state === 'Trimisă')
    .filter(
      (f) =>
        (!month || month === f.luna) &&
        [f.ownerName, f.numar, f.continut?.sofer].some((v) => clean(v).includes(search)),
    )
    .sort(
      (a, b) =>
        (b.luna || '').localeCompare(a.luna || '') ||
        (a.ownerName || '').localeCompare(b.ownerName || '', 'ro'),
    )
  const drivers = users
    .filter((u) => clean(u.name).includes(search) || clean(u.username).includes(search))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ro'))
  const stats = matching.map((f) => {
    const routes = Array.isArray(f.continut?.parcurs) ? f.continut.parcurs : []
    const values = routes.map((r) => totalKilometri(r)).filter(Boolean)
    const invalid = values.some((v) => !Number.isFinite(Number(v)))
    return {
      f,
      km: invalid ? null : values.reduce((sum, v) => sum + Number(v), 0),
      invalid,
      hasKm: values.length > 0,
    }
  })
  const fmt = (n) => n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })
  const invalid = stats.filter((s) => s.invalid).length
  const metrics = people
    ? [
        ['Conturi', drivers.length],
        ['Șoferi activi', drivers.filter((u) => u.active && u.role === 'sofer').length],
        ['Administratori', drivers.filter((u) => ['principal', 'admin'].includes(u.role)).length],
        ['Conturi inactive', drivers.filter((u) => !u.active).length],
      ]
    : [
        ['Foi de parcurs', matching.length],
        ['Șoferi cu foi', new Set(matching.map((f) => f.ownerUid || f.ownerName).filter(Boolean)).size],
        ['Camioane', new Set(matching.map((f) => clean(f.numar)).filter(Boolean)).size],
        ['Km înregistrați', fmt(stats.reduce((sum, s) => sum + (s.km ?? 0), 0))],
      ]
  const source = people ? 'users' : 'foi'
  return (
    <main className="beacris-admin">
      {!selected && (
        <>
          <AdminBar
            {...{ principal, people, waiting }}
            select={(next) => {
              setFinance(false)
              setPeople(next)
              setQuery('')
            }}
          />
          <div className="admin-head">
            <div>
              <small>ADMINISTRARE</small>
              <h2>Panoul flotei</h2>
            </div>
            <div className="switcher" role="group" aria-label="Secțiuni">
              {(principal ? ['Foi de parcurs', 'Utilizatori'] : ['Foi de parcurs']).map((name, i) => (
                <button
                  key={name}
                  aria-pressed={people === !!i}
                  onClick={() => {
                    setFinance(false)
                    setPeople(!!i)
                    setQuery('')
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          {principal && !people && <OwnerTools />}
          <News principal={principal} users={users} />
          {!people && loaded.foi && !errors.foi && (
            <>
              <Archive
                principal={principal}
                sheets={[...sheets.values()]}
                select={(id) => {
                  setFinance(false)
                  setSelectedId(id)
                }}
              />
              <Reports sheets={[...sheets.values()]} costs={costs} set={setFinance} />
            </>
          )}
          {principal && people && (
            <>
              <Accounts />
              <Distribute />
            </>
          )}
          {!people && (
            <Hub
              localData={
                loaded.foi && !errors.foi && reviews.ready && (!principal || (loaded.users && !errors.users))
                  ? {
                      costs: reporting ? costs : null,
                      issues,
                      onSheet: (id, date) => {
                        focus(date || '')
                        setSelectedId(id)
                        setFinance(false)
                        window.scrollTo(0, 0)
                      },
                    }
                  : null
              }
              principal={principal}
              users={users}
              assignments={assignments.rows}
              issues={issues.rows}
              sheets={[...sheets.values()]}
              waiting={waiting}
            />
          )}
          {principal && !people && loaded.foi && !errors.foi && (
            <button
              className="no-print"
              onClick={() =>
                download(
                  new Blob([JSON.stringify([...sheets.values()])], { type: 'application/json' }),
                  'BELACRIS-foi.json',
                )
              }
            >
              Descarcă toate foile · JSON
            </button>
          )}
          <div className="metrics">
            {metrics.map(([label, n]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{loaded[source] && !errors[source] ? n : EMPTY}</strong>
              </div>
            ))}
          </div>
          {!people && (
            <>
              <div className="opline">
                <button aria-pressed={pending} onClick={() => setPending(!pending)}>
                  {pending ? 'Toate foile' : 'Spre aprobare · ' + waiting}
                </button>
                {reviews.error}
              </div>
              <Issues readonly={!principal} issues={issues} />
              {!!stats.length && (
                <details className="ops">
                  <summary>Kilometri pe camion · selecția curentă</summary>
                  <Chart stats={stats} />
                </details>
              )}
            </>
          )}
          {people && assignments.error}
          <section className="register">
            <div className="filters">
              <input
                type="search"
                aria-label="Caută"
                placeholder={people ? 'Nume sau utilizator' : 'Caută șofer sau camion'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {!people && (
                <select aria-label="Filtrează luna" value={month} onChange={(e) => setMonth(e.target.value)}>
                  <option value="">Toate lunile</option>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {m.split('-').reverse().join(' / ')}
                    </option>
                  ))}
                </select>
              )}
              {(query || (!people && month)) && (
                <button
                  onClick={() => {
                    setQuery('')
                    setMonth('')
                  }}
                >
                  Resetează
                </button>
              )}
            </div>
            {!people && invalid > 0 && (
              <p role="alert">
                Foi excluse din totalul kilometrilor din cauza valorilor nevalide: {invalid}.
              </p>
            )}
            {errors[source] ? (
              <p role="alert">Date indisponibile · {errors[source]}</p>
            ) : !loaded[source] ? (
              <p>Se încarcă…</p>
            ) : !(people ? drivers : matching).length ? (
              <p>Nu există rezultate pentru această selecție.</p>
            ) : (
              <div className="beacris-admin-tablewrap">
                <table className={people ? 'beacris-admin-table' : 'beacris-admin-table sheets-list'}>
                  <thead>
                    <tr>
                      {(people
                        ? ['Nume', 'Rol', 'Stare', 'Vehicule și istoric']
                        : ['Șofer', 'Camion', 'Luna', 'Kilometri', 'Acțiune']
                      ).map((v) => (
                        <th key={v}>{v}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {people
                      ? drivers.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <strong>{u.name || EMPTY}</strong>
                              <br />
                              {u.username}
                            </td>
                            <td>
                              {u.role === 'principal'
                                ? 'Administrator principal'
                                : u.role === 'admin'
                                  ? 'Administrator'
                                  : u.role === 'sofer'
                                    ? 'Șofer'
                                    : u.role || EMPTY}
                            </td>
                            <td>
                              <span className={u.active ? 'active-status' : 'idle-status'}>
                                {u.active ? 'Activ' : 'Inactiv'}
                              </span>
                            </td>
                            <td>
                              <div>
                                Ultima autentificare ·{' '}
                                {u.lastAuth ? new Date(u.lastAuth * 1000).toLocaleString('ro-RO') : '—'}
                              </div>
                              <Access key={u.name + '-' + u.role} user={u} />
                              {u.role === 'sofer' && assignments.ready && (
                                <Assignment user={u} value={assignments.rows.find((a) => a.id === u.id)} />
                              )}
                            </td>
                          </tr>
                        ))
                      : stats.map(({ f, km, hasKm }) => (
                          <tr key={f.id}>
                            <td>
                              <strong>{f.ownerName || f.continut?.sofer || EMPTY}</strong>
                              <br />
                              <small>{reviewMap.get(f.id)?.state || 'În lucru'}</small>
                            </td>
                            <td>
                              <span className="plate">{f.numar || EMPTY}</span>
                            </td>
                            <td>{f.luna?.split('-').reverse().join(' / ') || EMPTY}</td>
                            <td>{km === null ? 'De verificat' : hasKm ? fmt(km) + ' km' : EMPTY}</td>
                            <td>
                              <button
                                onClick={() => {
                                  setExportError('')
                                  setFinance(false)
                                  setSelectedId(f.id)
                                  window.scrollTo(0, 0)
                                }}
                              >
                                Deschide →
                              </button>
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
      {selected && (
        <section className="beacris-admin-preview">
          <div className="beacris-admin-preview-head">
            <div>
              <h3>
                {selected.ownerName || 'Șofer'} — {selected.luna || ''}
              </h3>
              <p>{selected.numar || 'Camion nespecificat'} · Numai pentru citire</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => window.print()}>Tipărește</button>
              <button disabled={exporting} onClick={() => downloadWord(selected)}>
                {exporting ? 'Se pregătește...' : 'Word · luna întreagă'}
              </button>
              <button
                onClick={() => {
                  focus('')
                  setSelectedId(null)
                }}
              >
                Închide
              </button>
            </div>
          </div>
          {principal && (
            <RemoveSheet
              key={'remove-' + selected.id}
              sheet={selected}
              review={reviewMap.get(selected.id)}
              close={() => {
                focus('')
                setSelectedId(null)
              }}
            />
          )}
          {exportError && (
            <p role="alert" style={{ color: '#b91c1c' }}>
              {exportError}
            </p>
          )}
          {reviewMap.has(selected.id) && (
            <Review readonly={!principal} key={'review-' + selected.id} review={reviewMap.get(selected.id)} />
          )}
          {selected.ownerUid && (
            <div className="no-print">
              <History uid={selected.ownerUid} />
            </div>
          )}
          <Versions
            key={'versions-' + selected.id}
            data={selected}
            principal={principal}
            locked={locked(reviewMap.get(selected.id))}
          />
          <Foaie
            initialDay={focusDate}
            key={selected.id}
            month={selected.luna}
            data={normalize(selected.continut)}
          />
        </section>
      )}
    </main>
  )
}

function Chart({ stats }) {
  const sums = new Map()
  for (const { f, km } of stats) {
    if (km === null) continue
    const plate = f.numar?.toUpperCase().replace(/[ -]/g, '') || 'Nespecificat'
    sums.set(plate, (sums.get(plate) || 0) + km)
  }
  const max = Math.max(1, ...sums.values())
  return [...sums]
    .sort((a, b) => b[1] - a[1])
    .map(([plate, km]) => (
      <div key={plate} className="km-bar">
        <b>{plate}</b>
        <meter min={0} max={max} value={km} />
        <span>{km.toLocaleString('ro-RO')} km</span>
      </div>
    ))
}
