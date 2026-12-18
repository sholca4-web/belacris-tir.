import { publishDoc, cleanPlate, plates } from './central'
import { Issues, History } from './Operations'
import { event } from './fleet'
import { numberKm } from './routes'
import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, writeBatch, getDoc, Bytes } from 'firebase/firestore'
import { db } from './firebase'
import './Camioane.css'

const personalTypes = [
  'Permis de conducere',
  'Carte de identitate',
  'Card tahograf',
  'Atestat profesional',
  'Certificat ADR',
  'Aviz medical',
  'Aviz psihologic',
  'Pașaport',
  'Alt document',
]
const personalKey = '@personal'
const tabs = { tractor: 'TIR', trailer: 'Remorci', personal: 'Acte personale' }
const sharedDocuments = [
  'Certificat de înmatriculare (talon)',
  'Carte de identitate vehicul (CIV)',
  'Certificat ADR',
  'Contract de leasing sau închiriere',
]
const trailerTypes = [
  'RCA',
  'CASCO',
  'ITP',
  ...sharedDocuments,
  'Certificat ATP',
  'Revizie',
  'Reparație',
  'Anvelope',
  'Alt document',
]
const categories = [
  'RCA',
  'CASCO',
  'ITP',
  'Rovinietă',
  'Tahograf',
  ...sharedDocuments,
  'Copie conformă a licenței de transport',
  'Schimb de ulei',
  'Revizie',
  'Reparație',
  'Anvelope',
  'Alt document',
]
const chunkSize = 700000
const today = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const format = (date) => date?.split('-').reverse().join('.')
function remaining(item, day) {
  return item.expiry && !item.archived
    ? Math.round((Date.parse(item.expiry) - Date.parse(day)) / 86400000)
    : Infinity
}
function notice(days) {
  if (days < 0) return 'Termen depășit'
  if (days === 0) return 'Termen azi'
  if (days === 1) return 'Mâine'
  return 'În ' + days + ' zile'
}
const plateKey = (value) => value.toUpperCase().replace(/[\s-]/g, '')
function Icon({ truck }) {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {truck ? (
        <>
          <path d="M5 17H2V5h13v12H9m6-9h4l3 5v4h-1m-6-4h7m-7 4h2" />
          <circle cx="7" cy="17" r="2" />
          <circle cx="19" cy="17" r="2" />
        </>
      ) : (
        <path d="M5 2h10l4 4v16H5z M14 2v5h5 M8 11h8 M8 15h8 M8 19h5" />
      )}
    </svg>
  )
}

export default function Camioane({
  assignment,
  stats,
  routes,
  reviews,
  issues,
  onSheet,
  uid,
  profile,
  plate,
  open,
  alertsOnly,
  countAlerts,
  setPage,
}) {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('Se încarcă…')
  const [ready, setReady] = useState(false)
  const [day, setDay] = useState(today)
  const [selection, setSelection] = useState({})
  const [draft, setDraft] = useState(null)
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('tractor')
  const personal = tab === 'personal'
  const trailer = tab === 'trailer'
  const selected = selection[tab]
  function setSelected(id, mode = tab) {
    setSelection((prev) => ({ ...prev, [mode]: id }))
  }
  const types = personal ? personalTypes : trailer ? trailerTypes : categories
  const [history, setHistory] = useState(false)
  const path = ['camioaneSofer', uid, 'registru']
  useEffect(() => {
    const timer = setInterval(() => setDay(today()), 60000)
    const stop = onSnapshot(
      collection(db, 'camioaneSofer', uid, 'registru'),
      { includeMetadataChanges: true },
      (snap) => {
        setRows(snap.docs.map((d) => ({ ...d.data(), id: d.id })))
        setReady(true)
        setStatus(
          snap.metadata.hasPendingWrites
            ? 'Se sincronizează…'
            : snap.metadata.fromCache
              ? 'Date locale · conexiune neconfirmată'
              : '',
        )
      },
      () => {
        setReady(false)
        setStatus('Nu se poate accesa registrul de camioane. Verifică accesul Firebase.')
      },
    )
    return () => {
      clearInterval(timer)
      stop()
    }
  }, [uid])
  // Existing vehicles without a subtype are tractors.
  const vehicles = rows.filter((r) => r.kind === 'camion')
  const trucks = vehicles
    .filter((r) => (r.vehicleType === 'trailer') === trailer)
    .sort((a, b) => a.plate.localeCompare(b.plate))
  const truck = personal
    ? { id: personalKey, plate: 'Acte personale' }
    : trucks.find((t) => t.id === selected) ||
      (!trailer && trucks.find((t) => t.id === plateKey(plate || ''))) ||
      trucks[0]
  const entries = rows
    .filter((r) => r.kind === 'entry')
    .sort((a, b) => remaining(a, day) - remaining(b, day) || b.date.localeCompare(a.date))
  const assigned = [assignment?.truck, ...(assignment?.trailers || [])].filter(Boolean)
  const odometer = new Map()
  function track(id, n) {
    if (Number.isFinite(n)) odometer.set(id, Math.max(odometer.get(id) || 0, n))
  }
  entries.forEach((r) => track(r.truck, numberKm(r.km)))
  routes.forEach((r) => track(plateKey(plate || ''), numberKm(r.kmSosire)))
  const due = (r) => !r.archived && r.nextKm && odometer.get(r.truck) >= Number(r.nextKm)
  const alerts = entries.filter((r) => remaining(r, day) <= 30 || due(r))
  const severity = (r) =>
    due(r) || remaining(r, day) <= 3 ? 'urgent' : remaining(r, day) <= 7 ? 'soon' : 'notice'
  const alertText = (r) =>
    [
      due(r) ? 'Prag atins · ' + r.nextKm + ' km' : '',
      remaining(r, day) <= 30 ? notice(remaining(r, day)) : '',
    ]
      .filter(Boolean)
      .join(' · ')
  const count =
    alerts.length +
    reviews.rows.filter((r) => r.state === 'Returnată').length +
    issues.rows.filter((r) => r.state !== 'Rezolvată').length
  useEffect(() => {
    countAlerts?.(count)
  }, [count, countAlerts])
  function scope(id) {
    if (id === personalKey) return 'personal'
    return vehicles.find((v) => v.id === id)?.vehicleType === 'trailer' ? 'trailer' : 'tractor'
  }
  function subject(id) {
    if (id === personalKey) return tabs.personal
    const vehicle = vehicles.find((v) => v.id === id)
    return (vehicle?.vehicleType === 'trailer' ? 'Remorcă' : 'TIR') + ' · ' + (vehicle?.plate || id)
  }
  const current = entries.filter((r) => r.truck === truck?.id && !!r.archived === history)
  function start(item) {
    setDraft(item)
    setFile(null)
    setError('')
  }
  function change(key, value) {
    setDraft({ ...draft, [key]: value })
  }
  async function save(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const batch = writeBatch(db)
      if (draft.kind === 'camion') {
        const id = plateKey(draft.plate)
        if (!/^[A-Z0-9]{2,16}$/.test(id)) throw Error('Verifică numărul de înmatriculare.')
        if (vehicles.some((t) => t.id === id))
          throw Error('Numărul este deja înregistrat la ' + subject(id) + '.')
        batch.set(doc(db, ...path, id), {
          kind: 'camion',
          vehicleType: tab,
          plate: draft.plate.trim().toUpperCase(),
          model: draft.model.trim(),
        })
        event(batch, uid, 'Vehicul adăugat · ' + id)
        await batch.commit()
        setSelected(id)
      } else {
        if (draft.expiry && draft.expiry < draft.date)
          throw Error('Termenul nu poate fi anterior datei înregistrării.')
        if (draft.category === 'Alt document' && !draft.notes.trim())
          throw Error('Scrie denumirea documentului.')
        const ref = draft.id ? doc(db, ...path, draft.id) : doc(collection(db, ...path))
        const item = { ...draft }
        delete item.id
        if (file) {
          if (
            !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) ||
            !file.size ||
            file.size > 5 * 1024 * 1024
          )
            throw Error('Alege un PDF, JPG sau PNG de maximum 5 MB.')
          const bytes = new Uint8Array(await file.arrayBuffer())
          const count = Math.ceil(bytes.length / chunkSize)
          for (let i = 0; i < count; i++)
            batch.set(doc(ref, 'fisier', String(i)), {
              bytes: Bytes.fromUint8Array(bytes.slice(i * chunkSize, (i + 1) * chunkSize)),
            })
          for (let i = count; i < (item.file?.count || 0); i++) batch.delete(doc(ref, 'fisier', String(i)))
          item.file = { name: file.name, type: file.type, count }
        }
        batch.set(ref, item)
        event(
          batch,
          uid,
          personal
            ? 'Registru personal actualizat'
            : subject(item.truck) + ' · ' + item.category + (item.archived ? ' arhivat' : ' actualizat'),
        )
        await batch.commit()
        setHistory(!!item.archived)
      }
      setDraft(null)
    } catch (err) {
      setError(err.code ? 'Salvarea a eșuat. Verifică accesul și conexiunea.' : err.message)
    } finally {
      setBusy(false)
    }
  }
  async function download(item) {
    setError('')
    try {
      const chunks = await Promise.all(
        Array.from({ length: item.file.count }, (_, i) =>
          getDoc(doc(db, ...path, item.id, 'fisier', String(i))),
        ),
      )
      const blob = new Blob(
        chunks.map((s) => s.data().bytes.toUint8Array()),
        { type: item.file.type },
      )
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = item.file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    } catch {
      setError('Fișierul nu a putut fi descărcat. Verifică conexiunea.')
    }
  }
  if (!open)
    return (
      <main className={alertsOnly ? 'fleet menu alert-center' : 'fleet menu'}>
        {!alertsOnly && (
          <>
            <h2>Bine ai venit{profile.name ? ', ' + profile.name : ''}!</h2>
            <p>
              {new Date(day + 'T12:00:00').toLocaleDateString('ro-RO', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
            <div className="opline">
              <strong>
                {stats.count} curse · {Number(stats.total.toFixed(2))} km
              </strong>
              {!!assigned.length && <span>Alocare · {assigned.join(' / ')}</span>}
              <button onClick={() => setPage('alerts')}>Notificări · {count}</button>
            </div>
            <div className="choices">
              <button onClick={() => setPage('sofer')}>
                <Icon />
                <i aria-hidden="true">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M5 19 19 5M6 5h13v13" />
                  </svg>
                </i>
                <strong>Foaie de parcurs</strong>
                <span>Trasee, alimentări, kilometri și semnături</span>
              </button>
              <button onClick={() => setPage('camioane')}>
                <Icon truck />
                <i aria-hidden="true">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M5 19 19 5M6 5h13v13" />
                  </svg>
                </i>
                <strong>Documente și termene</strong>
                <span>Acte personale, TIR și remorci</span>
                {!!alerts.length && <b>Termene de verificat · {alerts.length}</b>}
              </button>
            </div>
          </>
        )}
        <h3 id="alerts">{alertsOnly ? 'Activitate și termene' : 'Notificări și activitate'}</h3>
        {alertsOnly && (
          <p>
            {!ready || !reviews.ready || !issues.ready
              ? 'Se verifică registrele…'
              : count
                ? count + ' de verificat'
                : 'Nicio alertă activă în datele disponibile'}
          </p>
        )}
        {reviews.error ||
          reviews.rows.slice(0, 12).map((r) => (
            <button className="deadline" key={r.id} onClick={() => onSheet(r.sheet.luna)}>
              <strong>
                {r.sheet.luna} · {r.state}
              </strong>
              {r.note || 'Vezi foaia'}
            </button>
          ))}
        {stats.count > 0 && stats.warnings.length > 0 && (
          <button className="deadline" onClick={() => setPage('sofer')}>
            Verifică foaia · {stats.warnings.length} observații
          </button>
        )}
        <Issues
          issues={issues}
          uid={uid}
          name={profile.name || 'Șofer'}
          vehicles={[...new Set([...assigned, ...vehicles.map((v) => v.plate), plate].filter(Boolean))]}
        />
        <History uid={uid} />
        {!!alerts.length && <h3>Termene de verificat</h3>}
        {alerts.map((r) => (
          <button
            type="button"
            className="deadline"
            key={r.id}
            onClick={() => {
              setTab(scope(r.truck))
              if (r.truck !== personalKey) setSelected(r.truck, scope(r.truck))
              setHistory(false)
              start(null)
              setPage('camioane')
            }}
          >
            <span>
              {subject(r.truck)} · <strong>{r.category}</strong>
            </span>
            <span>
              {r.expiry && format(r.expiry)} <b className={'warning ' + severity(r)}>{alertText(r)}</b>
            </span>
          </button>
        ))}
        {status && <p>{status}</p>}
      </main>
    )
  const vehicle = draft?.kind === 'camion'
  return (
    <main className="fleet">
      <button className="plain" disabled={busy} onClick={() => setPage('acasa')}>
        ← Meniu
      </button>
      <h2>Documente și termene</h2>
      {status && <p role="status">{status}</p>}
      {ready && !draft && (
        <>
          <div className="switcher" role="group" aria-label="Tipul documentelor">
            {Object.keys(tabs).map((mode) => (
              <button
                key={String(mode)}
                aria-pressed={tab === mode}
                onClick={() => {
                  setTab(mode)
                  setHistory(false)
                  setError('')
                }}
              >
                {tabs[mode]}
              </button>
            ))}
          </div>
          {personal && (
            <p>
              Actele tale sunt asociate contului tău, indiferent de camion. Pentru alerte este suficient să
              completezi datele. Atașarea unei copii este opțională.
            </p>
          )}
          <div className="fleet-bar">
            {truck && !personal && (
              <label>
                {trailer ? 'Remorcă / semiremorcă' : 'TIR · cap tractor'}
                <select
                  value={truck.id}
                  onChange={(e) => {
                    setSelected(e.target.value)
                    setHistory(false)
                    setError('')
                  }}
                >
                  {trucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.plate} {t.model}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!personal && (
              <button
                className="plain"
                onClick={() =>
                  start({ kind: 'camion', plate: trailer || trucks.length ? '' : plate || '', model: '' })
                }
              >
                {trailer ? '+ Adaugă remorcă' : '+ Adaugă TIR'}
              </button>
            )}
            {truck && (
              <button
                onClick={() =>
                  start({
                    kind: 'entry',
                    truck: truck.id,
                    category: types[0],
                    date: day,
                    expiry: '',
                    km: '',
                    nextKm: '',
                    notes: '',
                    archived: false,
                  })
                }
              >
                + Înregistrare nouă
              </button>
            )}
          </div>
          {!truck && (
            <p>
              {trailer
                ? 'Adaugă o remorcă sau semiremorcă. Fiecare număr are propriile documente și termene.'
                : 'Adaugă un cap tractor pentru a păstra documentele și istoricul lucrărilor.'}
            </p>
          )}
          {truck && (
            <>
              <p>Avertizările apar aici și în meniu cu 30 de zile înainte de termen.</p>
              <div className="fleet-bar">
                <h3>
                  {history ? 'Arhivă' : 'Registru'} · {truck.plate}
                </h3>
                <button className="plain" onClick={() => setHistory(!history)}>
                  {history ? 'Înapoi la registru' : 'Vezi arhiva'}
                </button>
              </div>
              {!current.length && <p>Nu există înregistrări în această listă.</p>}
              {current.map((r) => (
                <article key={r.id}>
                  <div>
                    <strong>{r.category}</strong> · {format(r.date)}
                    {r.documentNo && <p>Nr. document · {r.documentNo}</p>}
                    {r.expiry && (
                      <p>
                        Termen {format(r.expiry)}{' '}
                        {remaining(r, day) <= 30 && <b className="warning">{notice(remaining(r, day))}</b>}
                      </p>
                    )}
                    {r.km && <p>Kilometraj {r.km} km</p>}
                    {r.nextKm && (
                      <p>
                        Următoarea intervenție la {r.nextKm} km{' '}
                        {due(r) && <b className="warning urgent">Prag atins</b>}
                      </p>
                    )}
                    <p className="notes">{r.notes}</p>
                    {r.file && (
                      <button className="plain" onClick={() => download(r)}>
                        Descarcă · {r.file.name}
                      </button>
                    )}
                  </div>
                  {!personal && !history && plates(assignment).includes(cleanPlate(r.truck)) && (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (
                          !confirm(
                            'Copiezi categoria, termenul și fișierul în registrul comun pentru ' +
                              r.truck +
                              '? Administratorii și șoferii alocați vor vedea copia.',
                          )
                        )
                          return
                        setBusy(true)
                        try {
                          await publishDoc(cleanPlate(r.truck), r.category, r.expiry, null, r)
                          alert('Copie publicată în registrul flotei.')
                        } catch {
                          setError('Publicarea nu a fost confirmată. Verifică alocarea în registrul central.')
                        } finally {
                          setBusy(false)
                        }
                      }}
                    >
                      Copiază în flotă
                    </button>
                  )}
                  <button onClick={() => start(r)}>Editează</button>
                </article>
              ))}
            </>
          )}
        </>
      )}
      {draft && (
        <form onSubmit={save}>
          <fieldset disabled={busy}>
            <legend>
              {vehicle
                ? trailer
                  ? 'Remorcă nouă'
                  : 'Cap tractor nou'
                : subject(draft.truck) + ' · ' + (draft.id ? 'Editare' : 'Înregistrare nouă')}
            </legend>
            {vehicle ? (
              <>
                <label>
                  Număr de înmatriculare
                  <input
                    required
                    maxLength={20}
                    value={draft.plate}
                    onChange={(e) => change('plate', e.target.value)}
                  />
                </label>
                <label>
                  Marcă și model
                  <input
                    maxLength={90}
                    value={draft.model}
                    onChange={(e) => change('model', e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  Categorie
                  <select value={draft.category} onChange={(e) => change('category', e.target.value)}>
                    {types.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {personal ? 'Data emiterii' : 'Data documentului sau a lucrării'}
                  <input
                    required
                    type="date"
                    value={draft.date}
                    onChange={(e) => change('date', e.target.value)}
                  />
                </label>
                <label>
                  {personal ? 'Data expirării' : 'Expirare sau următorul termen'}
                  <input
                    type="date"
                    required={personal || categories.slice(0, 5).includes(draft.category)}
                    min={draft.date}
                    value={draft.expiry}
                    onChange={(e) => change('expiry', e.target.value)}
                  />
                </label>
                {!personal && (
                  <>
                    <label>
                      Kilometraj (km)
                      <input
                        type="number"
                        min="0"
                        value={draft.km}
                        onChange={(e) => change('km', e.target.value)}
                      />
                    </label>
                    <label>
                      Următoarea intervenție (km)
                      <input
                        type="number"
                        min={draft.km || 0}
                        value={draft.nextKm}
                        onChange={(e) => change('nextKm', e.target.value)}
                      />
                    </label>
                  </>
                )}
                {!personal && (
                  <label>
                    Număr document (opțional)
                    <input
                      maxLength={80}
                      value={draft.documentNo || ''}
                      onChange={(e) => change('documentNo', e.target.value)}
                    />
                  </label>
                )}
                <label>
                  Denumire și observații
                  <textarea
                    maxLength={3000}
                    rows={3}
                    value={draft.notes}
                    onChange={(e) => change('notes', e.target.value)}
                  />
                </label>
                <label>
                  {draft.file ? 'Înlocuiește ' + draft.file.name : 'Atașează document'} · PDF, JPG, PNG,
                  maximum 5 MB
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={(e) => setFile(e.target.files[0])}
                  />
                </label>
                {draft.id && (
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.archived}
                      onChange={(e) => change('archived', e.target.checked)}
                    />{' '}
                    Arhivat · fără avertizări
                  </label>
                )}
              </>
            )}
            <div className="fleet-bar">
              <button>{busy ? 'Se salvează…' : 'Salvează'}</button>
              <button type="button" className="plain" onClick={() => start(null)}>
                Anulează
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
    </main>
  )
}
