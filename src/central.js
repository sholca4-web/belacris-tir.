import {
  collection,
  doc,
  runTransaction,
  writeBatch,
  serverTimestamp,
  getDocFromServer,
  Bytes,
} from 'firebase/firestore'
import { db, auth } from './firebase'
import { event } from './fleet'
export const cleanPlate = (p) =>
  String(p || '')
    .toUpperCase()
    .replace(/[ -]/g, '')
export const plates = (a) => [a?.truck, ...(a?.trailers || [])].map(cleanPlate).filter(Boolean)
export const today = () => {
  const d = new Date()
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function assign(uid, truck, trailers) {
  const next = plates({ truck, trailers })
  if (next.length !== new Set(next).size || next.some((p) => !/^[A-Z0-9]{2,20}$/.test(p)))
    throw Error('Verifică numerele duplicate sau nevalide.')
  return runTransaction(db, async (t) => {
    const ref = doc(db, 'alocariV2', uid)
    const old = (await t.get(ref)).data()
    const ids = [...new Set([...plates(old), ...next])]
    const snaps = await Promise.all(ids.map((id) => t.get(doc(db, 'vehicule', id))))
    snaps.forEach((s) => {
      const before = s.data()
      const i = next.indexOf(s.id)
      if (i < 0) {
        if (before?.uid === uid)
          t.update(s.ref, { uid: '', state: before.state === 'În cursă' ? 'Disponibil' : before.state })
        return
      }
      if (before?.uid && before.uid !== uid)
        throw Error(s.id + ' este deja alocat. Retrage mai întâi alocarea anterioară.')
      const type = i ? 'Remorcă' : 'TIR'
      if (before && before.type !== type) throw Error('Tip incorect pentru ' + s.id)
      t.set(s.ref, { uid, type, state: before?.state || 'Disponibil', at: serverTimestamp() })
    })
    t.set(ref, { truck, trailers, at: serverTimestamp() })
    event(t, uid, truck ? 'Alocare · ' + next.join(', ') : 'Alocare retrasă · ' + plates(old).join(', '))
  })
}
export async function publishDoc(plate, category, expiry, file, original) {
  const batch = writeBatch(db),
    ref = doc(collection(db, 'acteFlota'))
  let info = original?.file || null
  if (file?.size) {
    if (file.size > 5242880 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type))
      throw Error('Alege PDF, JPG sau PNG de maximum 5 MB.')
    info = { name: file.name, type: file.type, count: Math.ceil(file.size / 700000) }
  }
  for (let i = 0; i < (info?.count || 0); i++) {
    const bytes = original
      ? (
          await getDocFromServer(
            doc(db, 'camioaneSofer', auth.currentUser.uid, 'registru', original.id, 'fisier', String(i)),
          )
        ).data().bytes
      : Bytes.fromUint8Array(new Uint8Array(await file.slice(700000 * i, 700000 * (i + 1)).arrayBuffer()))
    batch.set(doc(ref, 'fisier', String(i)), { bytes })
  }
  batch.set(ref, {
    plate,
    category,
    expiry: expiry || '',
    file: info,
    at: serverTimestamp(),
    author: auth.currentUser.uid,
  })
  await batch.commit()
}
export function download(blob, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export async function openFile(r) {
  const chunks = await Promise.all(
    Array.from({ length: r.file.count }, (_, i) =>
      getDocFromServer(doc(db, 'acteFlota', r.id, 'fisier', String(i))),
    ),
  )
  download(
    new Blob(
      chunks.map((s) => s.data().bytes.toUint8Array()),
      { type: r.file.type },
    ),
    r.file.name,
  )
}
export async function photo(file) {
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
