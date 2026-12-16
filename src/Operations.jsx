import { approve } from './fleet'
import { useState } from 'react'
import { useFleet, record } from './fleet'
const when = (stamp) => stamp?.toDate?.().toLocaleString('ro-RO') || 'În sincronizare'
const failure = 'Salvarea nu a fost confirmată. Verifică accesul și conexiunea.'
export function History({ uid }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="ops" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Istoric activitate</summary>
      {open && <Events uid={uid} />}
    </details>
  )
}
function Events({ uid }) {
  const log = useFleet('jurnalV2', uid)
  return (
    <>
      {log.error ||
        (!log.rows.length
          ? 'Nu există activitate înregistrată.'
          : log.rows.map((r) => (
              <p key={r.id}>
                <small>
                  {when(r.at)} · {r.actor === uid ? 'Șofer' : 'Administrator'}
                </small>
                <br />
                {r.text}
              </p>
            )))}
    </>
  )
}
export function Assignment({ user, value }) {
  const [msg, set] = useState('')
  async function submit(e) {
    e.preventDefault()
    const form = new FormData(e.target)
    const truck = form.get('truck').trim().toUpperCase()
    const trailers = [
      ...new Set(
        form
          .get('trailers')
          .split(',')
          .map((x) => x.trim().toUpperCase())
          .filter(Boolean),
      ),
    ]
    if (!truck && trailers.length) return set('Completează și capul tractor.')
    if ([truck, ...trailers].filter(Boolean).some((x) => !/^[A-Z0-9 -]{2,20}$/.test(x)))
      return set('Verifică numerele de înmatriculare.')
    set('Se salvează…')
    try {
      await record(
        'alocariV2',
        user.id,
        { truck, trailers },
        user.id,
        truck ? 'Alocare: ' + [truck, ...trailers].join(', ') : 'Alocare retrasă',
      )
      set('Salvat')
    } catch {
      set(failure)
    }
  }
  return (
    <details className="ops">
      <summary>{value?.truck || 'Alocă vehicule'}</summary>
      <form onSubmit={submit} key={value?.at?.seconds}>
        <label>
          Cap tractor
          <input name="truck" maxLength={20} defaultValue={value?.truck} />
        </label>
        <label>
          Remorci, separate prin virgulă
          <input name="trailers" maxLength={300} defaultValue={value?.trailers.join(', ')} />
        </label>
        <button>Salvează alocarea</button>
        <small>Golește ambele câmpuri pentru retragere.</small>
        {msg}
      </form>
      <History uid={user.id} />
    </details>
  )
}
async function photo(file) {
  if (!file?.size) return ''
  if (!file.type.startsWith('image/') || file.size > 15000000)
    throw Error('Alege o fotografie de maximum 15 MB.')
  const img = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1050 / Math.max(img.width, img.height))
  canvas.width = img.width * scale
  canvas.height = img.height * scale
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  const jpg = canvas.toDataURL('image/jpeg', 0.72)
  if (jpg.length >= 750000) throw Error('Alege o fotografie mai mică.')
  return jpg
}
export function Issues({ readonly, uid, name, vehicles = [], issues }) {
  const [busy, setBusy] = useState(false),
    [msg, set] = useState('')
  async function send(e, item) {
    e.preventDefault()
    const form = e.target,
      f = new FormData(form)
    setBusy(true)
    set('')
    try {
      if (item) {
        const state = f.get('state')
        await record(
          'incidenteV2',
          item.id,
          { state, note: f.get('note') },
          item.uid,
          item.plate + ' · ' + state,
          true,
        )
      } else {
        const data = {
          plate: f.get('plate').trim().toUpperCase(),
          uid,
          name,
          km: f.get('km'),
          problem: f.get('problem').trim(),
          priority: f.get('priority'),
          state: 'Raportată',
          photo: await photo(f.get('photo')),
        }
        if (!data.problem || !data.plate) throw Error('Completează vehiculul și descrierea.')
        await record('incidenteV2', null, data, uid, data.plate + ' · Defecțiune raportată')
        form.reset()
      }
      set('Salvat')
    } catch (err) {
      set(err.code ? failure : err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="ops">
      <summary>Defecțiuni · {issues.rows.filter((r) => r.state !== 'Rezolvată').length} deschise</summary>
      {issues.error ||
        (uid && (
          <form onSubmit={send}>
            <label>
              Vehicul
              <input required name="plate" maxLength={20} list="vehicles" defaultValue={vehicles[0] || ''} />
            </label>
            <datalist id="vehicles">
              {vehicles.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
            <label>
              Kilometraj
              <input type="number" min="0" name="km" />
            </label>
            <label>
              Prioritate
              <select name="priority">
                <option>Normală</option>
                <option>Urgentă</option>
              </select>
            </label>
            <label>
              Descriere
              <textarea name="problem" required maxLength={1500} />
            </label>
            <label>
              Fotografie opțională
              <input type="file" name="photo" accept="image/*" />
            </label>
            <button disabled={busy}>Raportează problema</button>
          </form>
        ))}
      <div role="status">{msg}</div>
      {issues.rows.map((r) => (
        <article key={r.id}>
          <div>
            <strong>
              {r.plate} · {r.state}
            </strong>
            <p>
              {r.name} · {when(r.at)} · {r.priority} {r.km && ' · ' + r.km + ' km'}
            </p>
            <p>{r.problem}</p>
            {r.photo && (
              <a href={r.photo} download="defectiune.jpg">
                <img width="140" alt="Descarcă fotografia" src={r.photo} />
              </a>
            )}
            {r.note && <p>Observații · {r.note}</p>}
          </div>
          {!readonly && !uid && (
            <form onSubmit={(e) => send(e, r)}>
              <select aria-label="Stare defecțiune" name="state" defaultValue={r.state}>
                {['Raportată', 'În lucru', 'Rezolvată'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input name="note" maxLength={500} placeholder="Observații" defaultValue={r.note} />
              <button disabled={busy}>Actualizează</button>
            </form>
          )}
        </article>
      ))}
    </details>
  )
}
export function Review({ readonly, review }) {
  const [msg, set] = useState('')
  async function decide(e) {
    e.preventDefault()
    const state = e.nativeEvent.submitter.value
    const note = new FormData(e.target).get('note')?.trim() || ''
    if (state === 'Returnată' && !note) return set('Scrie motivul returnării.')
    if (!confirm(state === 'Aprobată' ? 'Aprobi definitiv această versiune?' : 'Returnezi foaia șoferului?'))
      return
    try {
      if (readonly) await approve(review.id)
      else
        await record(
          'validariV2',
          review.id,
          { state, note },
          review.uid,
          review.sheet.luna + ' · ' + state,
          true,
        )
    } catch {
      set(failure)
    }
  }
  return (
    <div className="ops no-print">
      <strong>
        {review.state} · {when(review.at)}
      </strong>{' '}
      {review.note}
      {review.state === 'Trimisă' && (
        <form onSubmit={decide}>
          {!readonly && <input name="note" placeholder="Observații pentru șofer" maxLength={500} />}
          <button value="Aprobată">Aprobă definitiv</button>
          {!readonly && <button value="Returnată">Returnează</button>}
        </form>
      )}
      {msg}
    </div>
  )
}
