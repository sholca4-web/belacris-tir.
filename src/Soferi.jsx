import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'
import './Soferi.css'
import './FoaieModel.css'
import { exportFoaieWord } from './ExportWord'

import Foaie from './Foaie'
import { normalize } from './model'
const EMPTY = '—'

export default function Soferi() {
  const [users, setUsers] = useState([])
  const [foi, setFoi] = useState([])
  const [selectedId, setSelectedId] = useState(null)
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
    const stopUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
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
        setFoi(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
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
  }, [])
  const selected = foi.find((f) => f.id === selectedId)
  return (
    <main className="beacris-admin">
      <h2>Panou administrator BELACRIS</h2>
      <h3>Utilizatori ({users.length})</h3>
      {errors.users && <p role="alert">Eroare utilizatori: {errors.users}</p>}
      {!loaded.users && <p>Se încarcă utilizatorii...</p>}
      <div className="beacris-admin-tablewrap">
        <table className="beacris-admin-table">
          <thead>
            <tr>
              <th>Nume</th>
              <th>Rol</th>
              <th>Stare</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name || EMPTY}</td>
                <td>{u.role || EMPTY}</td>
                <td>{u.active ? 'Activ' : 'Inactiv'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Foi de parcurs sincronizate ({foi.length})</h3>
      {errors.foi && <p role="alert">Eroare foi: {errors.foi}</p>}
      {!loaded.foi && <p>Se încarcă foile...</p>}
      <div className="beacris-admin-tablewrap">
        <table className="beacris-admin-table">
          <thead>
            <tr>
              <th>Șofer</th>
              <th>Luna</th>
              <th>Camion</th>
              <th>Acțiune</th>
            </tr>
          </thead>
          <tbody>
            {foi.map((f) => (
              <tr key={f.id}>
                <td>{f.ownerName || EMPTY}</td>
                <td>{f.luna || EMPTY}</td>
                <td>{f.numar || EMPTY}</td>
                <td>
                  <button onClick={() => setSelectedId(f.id)}>Verifică foaia</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && (
        <section className="beacris-admin-preview">
          <div className="beacris-admin-preview-head">
            <div>
              <h3>
                {selected.ownerName || 'Șofer'} — {selected.luna || ''}
              </h3>
              <p>Vizualizare completă, numai pentru citire. Exportul Word este o versiune de test.</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => window.print()}>Tipărește</button>
              <button disabled={exporting} onClick={() => downloadWord(selected)}>
                {exporting ? 'Se pregătește...' : 'Word · luna întreagă'}
              </button>
              <button onClick={() => setSelectedId(null)}>Închide</button>
            </div>
          </div>
          {exportError && (
            <p role="alert" style={{ color: '#b91c1c' }}>
              {exportError}
            </p>
          )}
          <Foaie key={selected.id} month={selected.luna} data={normalize(selected.continut)} />
        </section>
      )}
    </main>
  )
}
