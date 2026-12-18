import { useEffect, useState } from 'react'
import {
  doc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  addDoc,
  setDoc,
} from 'firebase/firestore'
import { db, auth } from './firebase'
const time = (t) => t?.toDate().toLocaleString('ro-RO') || 'În curs'
export function News({ principal = false, users = [], expanded = false }) {
  const uid = auth.currentUser.uid
  const [rows, set] = useState([]),
    [msg, show] = useState(''),
    [busy, wait] = useState(false)
  useEffect(() => {
    const c = collection(db, 'anunturi')
    return onSnapshot(
      principal ? c : query(c, where('target', 'in', ['all', uid])),
      { includeMetadataChanges: true },
      (s) => {
        if (!s.metadata.fromCache)
          set(s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.at?.seconds - a.at?.seconds))
      },
      () => show('Anunțuri indisponibile.'),
    )
  }, [uid, principal])
  async function send(e) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form),
      text = f.get('text').trim(),
      target = f.get('target')
    if (
      !text ||
      !confirm(target === 'all' ? 'Publici anunțul pentru toți utilizatorii?' : 'Trimiți mesajul personal?')
    )
      return
    wait(true)
    try {
      await addDoc(collection(db, 'anunturi'), { text, target, at: serverTimestamp() })
      form.reset()
      show('Mesaj transmis.')
    } catch {
      show('Trimiterea nu a fost confirmată.')
    } finally {
      wait(false)
    }
  }
  return (
    <details className="ops no-print news-center" open={expanded}>
      <summary>Mesaje și anunțuri · {rows.length}</summary>
      {principal && (
        <form onSubmit={send}>
          <label>
            Destinatar
            <select name="target">
              <option value="all">Toți utilizatorii</option>
              {users
                .filter((u) => u.active && u.id !== uid)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.username || u.role}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Mesaj
            <textarea required name="text" maxLength={1500} />
          </label>
          <button disabled={busy}>Trimite mesaj</button>
        </form>
      )}
      <span role="status">{msg}</span>
      {expanded && !rows.length && !msg && <p>Nu sunt mesaje încărcate.</p>}
      {rows.map((r) => (
        <article key={r.id}>
          <div>
            <small>
              {time(r.at)} ·{' '}
              {r.target === 'all'
                ? 'Anunț general'
                : principal
                  ? users.find((u) => u.id === r.target)?.name || 'Individual'
                  : 'Mesaj personal'}
            </small>
            <p style={{ whiteSpace: 'pre-wrap' }}>{r.text}</p>
            <Receipt {...{ r, uid, principal, users }} />
          </div>
        </article>
      ))}
    </details>
  )
}
function Receipt({ r, uid, principal, users }) {
  const [seen, set] = useState(null),
    [err, show] = useState(false)
  useEffect(() => {
    const c = collection(db, 'anunturi', r.id, 'citiri')
    return onSnapshot(
      principal ? c : doc(c, uid),
      (s) =>
        set(principal ? s.docs.map((d) => ({ id: d.id, at: d.data().at })) : s.exists() ? [s.data()] : []),
      () => show(true),
    )
  }, [principal, r.id, uid])
  if (err) return 'Confirmare indisponibilă'
  if (!seen) return null
  if (principal)
    return (
      <small>
        Confirmări · {seen.length}{' '}
        {seen.map((s) => (
          <span key={s.id}>
            {' '}
            · {users.find((u) => u.id === s.id)?.name || 'Utilizator'} {time(s.at)}
          </span>
        ))}
      </small>
    )
  return seen.length ? (
    'Citit · ' + time(seen[0].at)
  ) : (
    <button
      onClick={() =>
        setDoc(doc(db, 'anunturi', r.id, 'citiri', uid), { at: serverTimestamp() }).catch(() => show(true))
      }
    >
      Am citit
    </button>
  )
}
