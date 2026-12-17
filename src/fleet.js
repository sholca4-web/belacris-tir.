import { useEffect, useState } from 'react'
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore'
import { db, auth } from './firebase'
export function useFleet(name, uid, enabled = true) {
  const [result, set] = useState({ rows: [], ready: false })
  useEffect(() => {
    if (!enabled) return
    const source =
      name === 'jurnalV2'
        ? query(collection(db, name, uid, 'evenimente'), orderBy('at', 'desc'), limit(80))
        : name === 'alocariV2' && uid
          ? doc(db, name, uid)
          : uid
            ? query(collection(db, name), where('uid', '==', uid))
            : collection(db, name)
    return onSnapshot(
      source,
      { includeMetadataChanges: true },
      (s) => {
        if (s.metadata.fromCache && (!uid || ['vehicule', 'costuri'].includes(name))) return
        const docs = s.docs ?? (s.exists() ? [s] : [])
        set({
          ready: true,
          rows: docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)),
        })
      },
      () => set({ rows: [], ready: false, error: 'Registru indisponibil. Verifică accesul Firebase.' }),
    )
  }, [name, uid, enabled])
  return result
}
export function event(batch, uid, text) {
  batch.set(doc(collection(db, 'jurnalV2', uid, 'evenimente')), {
    actor: auth.currentUser.uid,
    text: text.slice(0, 500),
    at: serverTimestamp(),
  })
}
export function record(name, id, values, uid, text, update = false) {
  const batch = writeBatch(db)
  const ref = id ? doc(db, name, id) : doc(collection(db, name))
  batch[update ? 'update' : 'set'](ref, { ...values, at: serverTimestamp() })
  event(batch, uid, text)
  return batch.commit()
}
export const locked = (v) => ['Trimisă', 'Aprobată'].includes(v?.state)
export function approve(id) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'validariV2', id), {
    state: 'Aprobată',
    at: serverTimestamp(),
    approvedBy: auth.currentUser.uid,
  })
  return batch.commit()
}
