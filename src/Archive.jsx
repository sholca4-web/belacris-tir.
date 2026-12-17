import { useEffect, useState } from 'react'
import {
  collection,
  doc,
  getDocsFromServer,
  query,
  orderBy,
  limit,
  startAfter,
  runTransaction,
  serverTimestamp,
  onSnapshot,
  setDoc,
  deleteDoc,
} from 'firebase/firestore'
import { db } from './firebase'
import { download, today } from './central'
import { event } from './fleet'
import { normalize } from './model'
import { summary } from './routes'
import { exportFoaieWord } from './ExportWord'
import Foaie from './Foaie'

const config = doc(db, 'config', 'arhiva')
const stamp = (r) => r.at.toDate().toLocaleString('ro-RO')
const km = (r) => summary(normalize(r.continut)).total
function useYears() {
  const [years, set] = useState(5)
  useEffect(
    () =>
      onSnapshot(
        config,
        (s) => set(s.data()?.years || 5),
        () => set(null),
      ),
    [],
  )
  return years
}
export function Archive({ principal, sheets, select }) {
  const [month, choose] = useState(today().slice(0, 7)),
    [term, search] = useState(''),
    [msg, show] = useState(''),
    [busy, wait] = useState(false)
  const years = useYears()
  const matches = sheets.filter(
    (s) =>
      s.luna === month && [s.ownerName, s.numar].join(' ').toLowerCase().includes(term.trim().toLowerCase()),
  )
  async function zip() {
    wait(true)
    show('')
    try {
      const { zipSync, strToU8 } = await import('fflate')
      const files = {}
      for (const [i, s] of matches.entries()) {
        const name = month + '/' + (i + 1) + '-' + (s.ownerName || 'sofer').replace(/[^a-zA-Z0-9_-]/g, '_')
        files[name + '.json'] = strToU8(JSON.stringify(s))
        files[name + '.docx'] = new Uint8Array(await (await exportFoaieWord(s, true)).arrayBuffer())
      }
      download(
        new Blob([zipSync(files, { level: 1 })], { type: 'application/zip' }),
        'BELACRIS-' + month + '.zip',
      )
    } catch {
      show('Export nereușit. Verifică foile și conexiunea.')
    } finally {
      wait(false)
    }
  }
  return (
    <details className="ops no-print">
      <summary>Arhivă și recuperare</summary>
      <p>
        Foile lunare rămân disponibile. Versiunile se salvează la modificare. Păstrare minimă · {years || '—'}{' '}
        ani. Nicio ștergere automată.
      </p>
      {principal && years && (
        <form
          key={years}
          onSubmit={async (e) => {
            e.preventDefault()
            const n = Number(new FormData(e.target).get('years'))
            if (!confirm('Setezi termenul minim la ' + n + ' ani pentru toate versiunile?')) return
            try {
              await setDoc(config, { years: n })
              show('Termen salvat.')
            } catch {
              show('Termen nesalvat.')
            }
          }}
        >
          <label>
            Ani de păstrare
            <input type="number" name="years" min={5} max={50} required defaultValue={years} />
          </label>
          <button>Salvează termenul</button>
        </form>
      )}
      <div className="opline">
        <label>
          An și lună
          <input type="month" value={month} onChange={(e) => choose(e.target.value)} />
        </label>
        <label>
          Șofer sau camion
          <input value={term} onChange={(e) => search(e.target.value)} />
        </label>
        <button disabled={busy || !matches.length} onClick={zip}>
          ZIP · Word și JSON ({matches.length})
        </button>
      </div>
      <div role="status">{msg}</div>
      {!matches.length && 'Nicio foaie pentru selecția curentă.'}
      {matches.map((s) => (
        <article key={s.id}>
          <strong>{s.ownerName}</strong>
          {s.numar} · {km(s)} km
          <button
            onClick={() => {
              select(s.id)
              window.scrollTo(0, 0)
            }}
          >
            Deschide istoricul
          </button>
        </article>
      ))}
    </details>
  )
}
export function Versions({ data, principal, locked }) {
  const [rows, set] = useState([]),
    [last, cursor] = useState(null),
    [done, end] = useState(false),
    [busy, wait] = useState(false),
    [msg, show] = useState(''),
    [preview, view] = useState(null),
    [other, compare] = useState('')
  const years = useYears()
  const ref = doc(db, 'foiParcurs', data.id)
  async function load(reset) {
    wait(true)
    show('')
    try {
      const q = query(
        collection(ref, 'versiuni'),
        orderBy('at', 'desc'),
        ...(!reset && last ? [startAfter(last)] : []),
        limit(25),
      )
      const page = await getDocsFromServer(q)
      const batch = page.docs.map((d) => ({ ...d.data(), id: d.id }))
      set((prev) => (reset ? batch : [...prev, ...batch]))
      cursor(page.docs.at(-1))
      end(batch.length < 25)
    } catch {
      show('Nu se poate citi istoricul. Verifică accesul și conexiunea.')
    } finally {
      wait(false)
    }
  }
  async function restore(r) {
    if (!confirm('Restaurezi copia din ' + stamp(r) + '? Versiunea curentă va fi păstrată.')) return
    wait(true)
    try {
      await runTransaction(db, async (t) => {
        const cur = (await t.get(ref)).data(),
          saved = (await t.get(doc(ref, 'versiuni', r.id))).data().sheet
        if (cur.version !== data.version || saved.ownerUid !== cur.ownerUid || saved.luna !== cur.luna)
          throw Error()
        const version = crypto.randomUUID()
        t.set(doc(ref, 'versiuni', version), { sheet: cur, at: serverTimestamp() })
        t.set(ref, {
          ownerUid: cur.ownerUid,
          ownerName: cur.ownerName || '',
          luna: cur.luna,
          numar: saved.numar || '',
          continut: saved.continut,
          version,
          base: cur.version || 'legacy',
        })
        event(t, cur.ownerUid, 'Restaurare · ' + cur.luna + ' · ' + stamp(r))
      })
      view(null)
      compare('')
      await load(true)
      show('Foaie restaurată. Versiunea înlocuită este în istoric.')
    } catch (err) {
      console.error(err.code)
      show('Restaurare refuzată. Verifică dacă foaia s-a schimbat sau este blocată.')
    } finally {
      wait(false)
    }
  }
  const [now] = useState(() => Date.now())
  const baseline = rows.find((r) => r.id === other)?.sheet || data
  const changes = preview
    ? Object.keys({ ...baseline.continut, ...preview.sheet.continut }).flatMap((k) => {
        const a = baseline.continut[k],
          b = preview.sheet.continut[k]
        if (!Array.isArray(a) && !Array.isArray(b)) return a === b ? [] : [k]
        return Array.from({ length: Math.max(a?.length || 0, b?.length || 0) }, (_, i) =>
          JSON.stringify(a?.[i]) !== JSON.stringify(b?.[i]) ? k + ' · rând ' + (i + 1) : null,
        ).filter(Boolean)
      })
    : []
  return (
    <details
      className="ops no-print"
      open
      onToggle={(e) => {
        if (e.currentTarget.open && !rows.length && !busy && !done) load(true)
      }}
    >
      <summary>Istoric și recuperare · {rows.length} versiuni încărcate</summary>
      <div className="opline">
        <button
          disabled={busy}
          onClick={() => {
            view(null)
            compare('')
            load(true)
          }}
        >
          Reîncarcă istoricul
        </button>
        <button onClick={() => download(new Blob([JSON.stringify(data)]), 'Foaie-' + data.luna + '.json')}>
          Descarcă foaia JSON
        </button>
      </div>
      <div role="status">{busy ? 'Se procesează…' : msg}</div>
      {locked && <p>Foaia trimisă sau aprobată este blocată.</p>}
      {preview && (
        <div>
          <strong>Copie din {stamp(preview)}</strong>
          <label>
            Compară cu
            <select value={other} onChange={(e) => compare(e.target.value)}>
              <option value="">Foaia curentă</option>
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {stamp(r)} · {km(r.sheet)} km
                </option>
              ))}
            </select>
          </label>
          <p>
            {km(preview.sheet)} km față de {km(baseline)} km · {changes.join(', ') || 'Conținut identic'}
          </p>
          <button onClick={() => view(null)}>Închide copia</button>
          <Foaie key={preview.id} month={data.luna} data={normalize(preview.sheet.continut)} />
        </div>
      )}
      {rows.map((r) => (
        <article key={r.id}>
          {stamp(r)} · {r.sheet.numar} · {km(r.sheet)} km
          <button
            onClick={() => {
              view(r)
              compare('')
            }}
          >
            Vezi și compară
          </button>
          <button onClick={() => download(new Blob([JSON.stringify(r.sheet)]), 'Versiune-' + r.id + '.json')}>
            Descarcă
          </button>
          {principal && !locked && (
            <button disabled={busy} onClick={() => restore(r)}>
              Restaurează
            </button>
          )}
          {principal && years && now - r.at.toMillis() > years * 366 * 86400000 && (
            <button
              disabled={busy}
              onClick={async () => {
                if (!confirm('Ștergi definitiv această copie din ' + stamp(r) + '?')) return
                try {
                  await deleteDoc(doc(ref, 'versiuni', r.id))
                  view(null)
                  await load(true)
                } catch {
                  show('Ștergere refuzată.')
                }
              }}
            >
              Șterge copia
            </button>
          )}
        </article>
      ))}
      {!rows.length && done && 'Nu există versiuni anterioare.'}
      {!done && (
        <button disabled={busy} onClick={() => load(false)}>
          Încarcă versiunile mai vechi
        </button>
      )}
    </details>
  )
}
