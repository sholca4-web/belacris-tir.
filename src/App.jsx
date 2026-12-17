import { Hub, Versions } from './Hub'
import { TripTools } from './TripTools'
import { summary, departure, filled } from './routes'
import { useFleet, locked, event, record } from './fleet'
import Camioane from './Camioane'
import { useEffect, useRef, useState } from 'react'
import './App.css'
import './FoaieModel.css'
import { doc, onSnapshot, writeBatch, serverTimestamp, getDocFromServer } from 'firebase/firestore'
import { auth, db } from './firebase'

import Foaie from './Foaie'
import { normalize } from './model'
const initial = normalize()
function equivalent(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => Object.hasOwn(b, k) && equivalent(a[k], b[k]))
  )
}
function SignModal({ onSave, onClose }) {
  const canvas = useRef(null)
  const drawing = useRef(false)
  useEffect(() => {
    const el = canvas.current
    const ctx = el.getContext('2d')
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#111827'
  }, [])
  function coords(e) {
    const r = canvas.current.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) * canvas.current.width) / r.width,
      y: ((e.clientY - r.top) * canvas.current.height) / r.height,
    }
  }
  function down(e) {
    e.preventDefault()
    canvas.current.setPointerCapture(e.pointerId)
    drawing.current = true
    const p = coords(e)
    const ctx = canvas.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.1, p.y + 0.1)
    ctx.stroke()
  }
  function move(e) {
    if (!drawing.current) return
    const p = coords(e),
      ctx = canvas.current.getContext('2d')
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  return (
    <div className="overlay">
      <div className="modal">
        <h3>Semnează în chenar</h3>
        <p>Cu degetul pe telefon sau mouse-ul pe calculator.</p>
        <canvas
          ref={canvas}
          width="650"
          height="220"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
        <div className="actions">
          <button onClick={() => canvas.current.getContext('2d').clearRect(0, 0, 650, 220)}>Șterge</button>
          <button onClick={onClose}>Anulează</button>
          <button onClick={() => onSave(canvas.current.toDataURL('image/png'))}>Salvează semnătura</button>
        </div>
      </div>
    </div>
  )
}
function App({ profil, onBusy }) {
  const baseSheet = useRef(null)
  const [page, setPage] = useState('acasa')
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const uid = auth.currentUser?.uid
  const sheetId = uid ? `${uid}_${month}` : null
  const [fisa, setFisa] = useState(() => structuredClone(initial))
  const assignments = useFleet('alocariV2', uid)
  const assignment = assignments.rows[0]
  const reviews = useFleet('validariV2', uid)
  const review = reviews.rows.find((r) => r.id === sheetId)
  const issues = useFleet('incidenteV2', uid)
  const [previous, setPrevious] = useState(null)
  const [failed, setFailed] = useState(null)
  const [newSheet, setNewSheet] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  useEffect(() => {
    onBusy?.(pending || sending || !!failed)
  }, [pending, sending, failed, onBusy])
  const [loaded, setLoaded] = useState(false)
  const [status, setStatus] = useState('Se încarcă foaia...')
  const [signatureTarget, setSignatureTarget] = useState(null)
  const dirtyRef = useRef(false)
  const timerRef = useRef(null)
  const dataRef = useRef(structuredClone(initial))
  const docRef = useRef(null)
  const assigned = useRef('')
  useEffect(() => {
    assigned.current = assignment?.truck || ''
  }, [assignment])
  useEffect(() => {
    function warn(e) {
      if (dirtyRef.current || failed || pending) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [failed, pending])

  useEffect(() => {
    if (!sheetId || !uid) return
    baseSheet.current = null
    let active = true
    clearTimeout(timerRef.current)
    dirtyRef.current = false
    timerRef.current = null
    setPrevious(null)
    setNewSheet(false)
    setMessage('')
    setLoaded(false)
    setStatus('Se încarcă foaia...')
    const empty = structuredClone(initial)
    empty.numar = assigned.current
    empty.sofer = profil.name || ''
    dataRef.current = empty
    setFisa(empty)
    const reference = doc(db, 'foiParcurs', sheetId)
    docRef.current = reference
    const unsubscribe = onSnapshot(
      reference,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!active) return
        const waiting = snapshot.metadata.hasPendingWrites
        const unavailable = snapshot.metadata.fromCache && !snapshot.exists()
        setNewSheet(!snapshot.exists() && !unavailable)
        if (!timerRef.current) setPending(waiting)
        // Nu suprascriem ceea ce tastează șoferul înainte de sincronizare.
        if (!dirtyRef.current || (!waiting && !timerRef.current)) {
          baseSheet.current = snapshot.data() || null
          if (snapshot.exists()) {
            const values = snapshot.data().continut || {}
            const normalized = normalize(values)
            if (!dirtyRef.current && !equivalent(dataRef.current, normalized)) setPrevious(null)
            dataRef.current = normalized
            setFisa(normalized)
          }
          if (!waiting) dirtyRef.current = false
        }
        setLoaded(!unavailable)
        setStatus(
          waiting
            ? 'Modificări în așteptarea serverului'
            : snapshot.metadata.fromCache
              ? 'Date locale · conexiunea nu este confirmată'
              : 'Sincronizat cu Firebase',
        )
      },
      (error) => {
        console.error('Firestore:', error)
        if (active) {
          setLoaded(false)
          setStatus(`Eroare de sincronizare: ${error.code || error.message}`)
        }
      },
    )
    return () => {
      active = false
      clearTimeout(timerRef.current)
      unsubscribe()
    }
  }, [sheetId, uid, profil.name])

  const lastSent = useRef(null)
  const changes = useRef(new Set())
  function saveNow(reference, values) {
    if (!reference || !uid) return
    setStatus('Salvare în curs...')
    if (new Blob([JSON.stringify(values)]).size > 990000) {
      setFailed(values)
      setPending(false)
      setStatus('Foaia este prea mare pentru sincronizare. Descarcă o copie înainte de a continua.')
      return
    }
    const prior = baseSheet.current
    const payload = {
      version: crypto.randomUUID(),
      base: prior ? prior.version || 'legacy' : 'new',
      ownerUid: uid,
      ownerName: profil?.name || 'Șofer',
      luna: month,
      numar: values.numar || '',
      continut: values,
    }
    // Așteaptă confirmarea serverului prin onSnapshot; offline scrierea rămâne în coadă.
    lastSent.current = values
    const batch = writeBatch(db)
    if (prior) batch.set(doc(reference, 'versiuni', payload.version), { sheet: prior, at: serverTimestamp() })
    batch.set(reference, payload)
    baseSheet.current = payload
    event(batch, uid, month + ' · ' + [...changes.current].join(', '))
    changes.current.clear()
    batch.commit().catch((error) => {
      if (docRef.current !== reference) return
      if (!timerRef.current && values === lastSent.current) {
        setFailed(values)
        setPending(false)
      }
      console.error('Eroare salvare foaie:', error)
      setStatus('Conflict sau salvare respinsă. Descarcă modificările și verifică versiunea serverului.')
    })
  }

  const activeData =
    newSheet && !fisa.numar && assignment?.truck ? { ...fisa, numar: assignment.truck } : fisa
  const visible = locked(review) ? normalize(review.sheet.continut) : failed || activeData
  const canEdit = loaded && reviews.ready && !locked(review) && !sending && !failed
  async function submit() {
    if (
      !canEdit ||
      dirtyRef.current ||
      !confirm('Trimiți foaia? Editarea se oprește până la decizia administratorului.')
    )
      return
    setSending(true)
    try {
      const current = await getDocFromServer(docRef.current)
      const sheet = current.data()
      if (
        !sheet ||
        summary(normalize(sheet.continut)).warnings.length ||
        !equivalent(normalize(sheet.continut), dataRef.current)
      )
        throw Error()
      await record(
        'validariV2',
        sheetId,
        { uid, sheet, state: 'Trimisă', note: '' },
        uid,
        month + ' · Trimisă spre aprobare',
      )
      setMessage('')
    } catch {
      setMessage('Trimitere nereușită. Verifică sincronizarea și reîncearcă.')
    } finally {
      setSending(false)
    }
  }
  function updateFisa(makeNext, description = 'Modificare foaie') {
    if (!canEdit) return
    changes.current.add(description)
    const base =
      newSheet && !dataRef.current.numar && assignment?.truck
        ? { ...dataRef.current, numar: assignment.truck }
        : dataRef.current
    setPrevious(base)
    setPending(true)
    const next = makeNext(base)
    dataRef.current = next
    dirtyRef.current = true
    setFisa(next)
    setStatus('Modificări nesincronizate...')
    clearTimeout(timerRef.current)
    const reference = docRef.current
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      saveNow(reference, dataRef.current)
    }, 650)
  }

  function changeMonth(next) {
    if (!next || next === month || pending || sending || failed) return

    setLoaded(false)
    setMonth(next)
  }

  function setHeader(k, v) {
    updateFisa((f) => ({ ...f, [k]: v }), 'Antet · ' + k)
  }
  function setCell(section, index, k, v, day) {
    updateFisa(
      (f) => {
        const rows = [...f[section]]
        const row = { ...rows[index] }
        if (section === 'parcurs' && k === 'data' && v && v !== 'Liber' && !filled(row))
          Object.assign(row, departure(rows, index))
        if (day && !row.data) row.data = day
        if (k === 'data') {
          if (v === 'Liber') {
            row.liber = true
          } else {
            delete row.liber
            row.data = v
          }
        } else row[k] = v
        rows[index] = row
        if (section === 'stationari' && v && (k === 'da' || k === 'nu')) {
          rows[index][k === 'da' ? 'nu' : 'da'] = ''
        }
        return { ...f, [section]: rows }
      },
      section + ' · rând ' + (index + 1) + ' · ' + k,
    )
  }
  function sign(section, index, day) {
    setSignatureTarget({ section, index, day })
  }
  return (
    <div className="application">
      {failed && (
        <div role="alert" className="ops">
          Salvarea nu a fost confirmată. Am păstrat copia în această pagină. Nu închide fereastra.
          <button
            onClick={() => {
              const link = document.createElement('a')
              link.href = URL.createObjectURL(
                new Blob([JSON.stringify(failed)], { type: 'application/json' }),
              )
              link.download = 'Foaie-' + month + '.json'
              link.click()
              setTimeout(() => URL.revokeObjectURL(link.href), 3000)
            }}
          >
            Descarcă copia
          </button>
          {!locked(review) && (
            <button
              onClick={async () => {
                let latest
                try {
                  latest = (await getDocFromServer(docRef.current)).data() || null
                } catch {
                  return setStatus('Nu se poate verifica serverul.')
                }
                if (
                  !confirm(
                    'Reîncerci salvarea peste versiunea curentă a serverului? Aceasta va rămâne în istoric.',
                  )
                )
                  return
                baseSheet.current = latest
                setFailed(null)
                setPending(true)
                dirtyRef.current = true
                dataRef.current = failed
                setFisa(failed)
                changes.current.add('Reîncercare')
                saveNow(docRef.current, failed)
              }}
            >
              Reîncearcă salvarea
            </button>
          )}
          <button
            onClick={() => {
              if (confirm('Renunți la copia nesalvată?')) {
                setFailed(null)
                dirtyRef.current = false
              }
            }}
          >
            Renunță la copie
          </button>
        </div>
      )}
      {page === 'camioane' && <Hub uid={uid} month={month} km={visible} />}
      {page !== 'sofer' ? (
        <Camioane
          key={uid}
          uid={uid}
          profile={profil}
          assignment={assignment}
          issues={issues}
          reviews={reviews}
          stats={summary(visible)}
          routes={visible.parcurs}
          onSheet={(m) => {
            if (m !== month && (pending || failed || sending)) return
            changeMonth(m)
            setPage('sofer')
          }}
          plate={visible.numar}
          open={page === 'camioane'}
          setPage={setPage}
        />
      ) : (
        <>
          <div className="toolbar">
            <button onClick={() => setPage('acasa')}>← Înapoi</button>
            <label>
              Luna foii{' '}
              <input
                type="month"
                disabled={sending || pending || !!failed}
                value={month}
                onChange={(e) => changeMonth(e.target.value)}
              />
            </label>
            <span>{status}</span>
            <button onClick={() => window.print()}>Tipărește</button>
          </div>
          {reviews.error && <p role="alert">{reviews.error} Editarea este oprită.</p>}
          {canEdit && assignment?.truck && (
            <div className="opline no-print">
              Alocare · {[assignment.truck, ...assignment.trailers].join(' · ')}
              {visible.numar !== assignment.truck && (
                <button onClick={() => setHeader('numar', assignment.truck)}>
                  Folosește {assignment.truck}
                </button>
              )}
            </div>
          )}
          <Versions
            id={sheetId}
            data={visible}
            restore={canEdit && !pending ? (values) => updateFisa(() => values, 'Restaurare versiune') : null}
          />
          <TripTools
            key={sheetId}
            month={month}
            data={visible}
            change={canEdit ? updateFisa : null}
            undo={
              previous
                ? () => {
                    updateFisa(() => previous, 'Anulare')
                    setPrevious(null)
                  }
                : undefined
            }
            canSend={status === 'Sincronizat cu Firebase'}
            review={review}
            submit={submit}
            message={message}
          />
          <Foaie
            key={month}
            month={month}
            data={visible}
            edit={canEdit ? setCell : null}
            header={canEdit ? setHeader : null}
            sign={sign}
          />
        </>
      )}
      <nav className="driver-nav" aria-label="Navigare șofer">
        {[
          ['acasa', 'Acasă'],
          ['sofer', 'Parcurs'],
          ['camioane', 'Vehicul'],
          ['alerts', 'Alerte'],
          ['account', 'Cont'],
        ].map(([key, title]) => (
          <button
            key={key}
            aria-current={key === page}
            onClick={() => {
              if (key === 'account') {
                const el = document.querySelector('.password-box')
                if (el) {
                  el.open = true
                  el.scrollIntoView({ block: 'center' })
                }
                return
              }
              setPage(key === 'alerts' ? 'acasa' : key)
              requestAnimationFrame(() =>
                key === 'alerts'
                  ? document.getElementById('alerts')?.scrollIntoView({ block: 'center' })
                  : window.scrollTo(0, 0),
              )
            }}
          >
            {title}
          </button>
        ))}
      </nav>
      {signatureTarget && (
        <SignModal
          onClose={() => setSignatureTarget(null)}
          onSave={(data) => {
            setCell(signatureTarget.section, signatureTarget.index, 'semnatura', data, signatureTarget.day)
            setSignatureTarget(null)
          }}
        />
      )}
    </div>
  )
}
export default App
