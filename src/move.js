import { doc, collection, runTransaction, serverTimestamp } from 'firebase/firestore'
import { getAuth } from 'firebase/auth'
export function move(db, id, item, expected, actor = getAuth().currentUser.uid) {
  const event = (batch, uid, text) =>
    batch.set(doc(collection(db, 'jurnalV2', uid, 'evenimente')), { actor, text, at: serverTimestamp() })
  const live = doc(db, 'foiParcurs', id),
    review = doc(db, 'validariV2', id)
  const bin = item ? doc(db, 'cosFoi', item.id) : doc(collection(db, 'cosFoi'))
  const copy = doc(db, 'cosValidari', bin.id)
  return runTransaction(db, async (t) => {
    const sheet = await t.get(live),
      state = await t.get(review)
    const log = () =>
      t.set(doc(db, 'mutari', id), { slot: bin.id, kind: item ? 'restaurare' : 'cos', at: serverTimestamp() })
    if (item) {
      if (sheet.exists() || state.exists())
        throw Error('Există deja o foaie pentru această lună. Nu am suprascris-o.')
      const saved = (await t.get(bin)).data()
      if (!saved || saved.source !== id) throw Error('Copia nu mai este disponibilă.')
      const approval = saved.review ? (await t.get(copy)).data() : null
      if (saved.review && !approval) throw Error('Lipsește starea foii.')
      log()
      t.set(live, saved.sheet)
      t.delete(bin)
      if (approval) {
        t.set(review, approval)
        t.delete(copy)
      }
      event(t, saved.sheet.ownerUid, 'Restaurare din coș · ' + saved.sheet.luna)
    } else {
      const data = sheet.data()
      if (!data || data.version !== expected.version || state.data()?.state !== expected.state)
        throw Error('Foaia s-a schimbat. Redeschide-o înainte de ștergere.')
      log()
      t.set(bin, {
        source: id,
        sheet: data,
        at: serverTimestamp(),
        review: state.exists(),
        state: state.data()?.state || 'În lucru',
      })
      if (state.exists()) {
        t.set(copy, state.data())
        t.delete(review)
      }
      t.delete(live)
      event(t, data.ownerUid, 'Mutare în coș · ' + data.luna)
    }
  })
}
