import { useEffect, useRef, useState } from 'react'
import './App.css'
import './FoaieModel.css'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { auth, db } from './firebase'

import Foaie from './Foaie'
import { normalize } from './model'
const initial = normalize()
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
function App({ profil }) {
  const [page, setPage] = useState(profil?.role === 'admin' ? 'admin' : 'sofer')
  const esteAdmin = profil?.role === 'admin'

  function schimbaPagina(destinatie) {
    if (destinatie === 'admin' && !esteAdmin) {
      return
    }

    setPage(destinatie)
  }

  const [month, setMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const uid = auth.currentUser?.uid
  const sheetId = uid ? `${uid}_${month}` : null
  const [fisa, setFisa] = useState(() => structuredClone(initial))
  const [loaded, setLoaded] = useState(false)
  const [status, setStatus] = useState('Se încarcă foaia...')
  const [signatureTarget, setSignatureTarget] = useState(null)
  const dirtyRef = useRef(false)
  const timerRef = useRef(null)
  const dataRef = useRef(structuredClone(initial))
  const docRef = useRef(null)

  useEffect(() => {
    if (!sheetId || !uid) return
    let active = true
    clearTimeout(timerRef.current)
    dirtyRef.current = false
    setLoaded(false)
    setStatus('Se încarcă foaia...')
    const empty = structuredClone(initial)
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
        // Nu suprascriem ceea ce tastează șoferul înainte de sincronizare.
        if (!dirtyRef.current || (!waiting && !timerRef.current)) {
          if (snapshot.exists()) {
            const values = snapshot.data().continut || {}
            const normalized = normalize(values)
            dataRef.current = normalized
            setFisa(normalized)
          }
          if (!waiting) dirtyRef.current = false
        }
        setLoaded(true)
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
          setLoaded(true)
          setStatus(`Eroare de sincronizare: ${error.code || error.message}`)
        }
      },
    )
    return () => {
      active = false
      clearTimeout(timerRef.current)
      unsubscribe()
    }
  }, [sheetId, uid])

  function saveNow(reference, values) {
    if (!reference || !uid) return
    setStatus('Salvare în curs...')
    const payload = {
      ownerUid: uid,
      ownerName: profil?.name || 'Șofer',
      luna: month,
      numar: values.numar || '',
      continut: values,
    }
    // Așteaptă confirmarea serverului prin onSnapshot; offline scrierea rămâne în coadă.
    setDoc(reference, payload).catch((error) => {
      console.error('Eroare salvare foaie:', error)
      setStatus(`Salvarea a eșuat: ${error.code || error.message}`)
    })
  }

  function updateFisa(makeNext) {
    if (!loaded) return
    const next = makeNext(dataRef.current)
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
    if (!next || next === month) return
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
      saveNow(docRef.current, dataRef.current)
    }
    setMonth(next)
  }

  function setHeader(k, v) {
    updateFisa((f) => ({ ...f, [k]: v }))
  }
  function setCell(section, index, k, v, day) {
    updateFisa((f) => {
      const rows = [...f[section]]
      const row = { ...rows[index] }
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
    })
  }
  function sign(section, index, day) {
    setSignatureTarget({ section, index, day })
  }
  return (
    <div className="application">
      <header className="topbar">
        <strong>BELACRIS SRL</strong>
        <span>Gestionare foi de parcurs</span>
      </header>
      {page === 'acasa' ? (
        <main className="home">
          <h2>Bine ai venit!</h2>
          <p>Alege modul de utilizare</p>
          <button onClick={() => setPage('sofer')}>🚛 Panou șofer</button>
          <button onClick={() => setPage('admin')}>🖥️ Panou administrator</button>
          <p className="muted">Conturile sunt în Firebase; folosește date fictive la testare.</p>
        </main>
      ) : page === 'admin' ? (
        <main className="home">
          <h2>Panou administrator</h2>
          <p>Va afișa foile sincronizate după configurarea conturilor și a bazei de date.</p>
          <button onClick={() => setPage('acasa')}>Înapoi</button>
        </main>
      ) : (
        <>
          <div className="toolbar">
            <button onClick={() => setPage('acasa')}>← Înapoi</button>
            <label>
              Luna foii <input type="month" value={month} onChange={(e) => changeMonth(e.target.value)} />
            </label>
            <span>{status}</span>
            <button onClick={() => window.print()}>Tipărește</button>
          </div>
          <Foaie key={month} month={month} data={fisa} edit={setCell} header={setHeader} sign={sign} />
        </>
      )}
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
