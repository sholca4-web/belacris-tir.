import { move } from '../src/move.js'
import wrapper from './camioane.cjs'
const projectId = 'demo-belacris'
const content = wrapper.policy(
  "rules_version = '2';service cloud.firestore { match /databases/{database}/documents { match /users/{uid} {} match /foiParcurs/{id} {} }}",
  'boss',
)
const url = 'http://127.0.0.1:8097'
const response = await fetch(url + '/emulator/v1/projects/' + projectId + ':securityRules', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
})
if (!response.ok) throw Error(await response.text())
const seed = await fetch(url + '/v1/projects/' + projectId + '/databases/(default)/documents/users/boss', {
  method: 'PATCH',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { active: { booleanValue: true }, role: { stringValue: 'principal' } } }),
})
if (!seed.ok) throw Error('seed')
import { initializeApp } from 'firebase/app'
import {
  limit,
  orderBy,
  startAfter,
  deleteDoc,
  writeBatch,
  getDocs,
  collection,
  query,
  where,
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  terminate,
  setLogLevel,
  serverTimestamp,
} from 'firebase/firestore'
import assert from 'node:assert/strict'
setLogLevel('silent')
const app = (uid) => {
  const db = getFirestore(initializeApp({ projectId: 'demo-belacris' }, uid))
  connectFirestoreEmulator(db, '127.0.0.1', 8097, {
    mockUserToken: { sub: uid, auth_time: 1700000000, email_verified: true },
  })
  return db
}
const admin = app('boss'),
  key = 'u' + Date.now(),
  rev = key + 'rev',
  driver = app(key),
  reviewer = app(rev)
const denied = (p) => assert.rejects(p, { code: 'permission-denied' })
const profile = { role: 'sofer', active: true, name: 'Test', username: key }
await setDoc(doc(admin, 'users', key), profile)
await setDoc(doc(admin, 'users', rev), { ...profile, role: 'admin', username: rev })
await denied(setDoc(doc(admin, 'users', key + 'x'), { ...profile, role: 'principal' }))
await denied(setDoc(doc(reviewer, 'users', key + 'x'), profile))
await denied(updateDoc(doc(reviewer, 'users', rev), { role: 'principal' }))
await denied(updateDoc(doc(driver, 'users', key), { role: 'admin' }))
await denied(setDoc(doc(reviewer, 'alocariV2', key), { truck: 'x', trailers: [], at: serverTimestamp() }))
const luna = '2026-01',
  id = key + '_' + luna,
  sheet = { ownerUid: key, luna, continut: {}, version: 'v1', base: 'new' }
const ref = (db) => doc(db, 'validariV2', id)
await getDoc(doc(driver, 'foiParcurs', id))
await setDoc(doc(driver, 'foiParcurs', id), sheet)
await denied(setDoc(doc(driver, 'foiParcurs', id), { ...sheet, base: 'new', version: 'competing' }))
const key2 = key + 'second',
  second = app(key2)
await setDoc(doc(admin, 'users', key2), { ...profile, username: key2 })
const vehicle = doc(admin, 'vehicule', key)
const act = (user) => doc(user, 'acteFlota', key)
await setDoc(vehicle, { uid: key, state: 'Disponibil', type: 'TIR' })
await setDoc(act(driver), {
  author: key,
  plate: key,
  category: 'RCA',
  expiry: '2030-01-01',
  at: serverTimestamp(),
})
await denied(getDoc(act(second)))
await denied(updateDoc(doc(reviewer, 'vehicule', key), { uid: key2 }))
await updateDoc(vehicle, { uid: key2 })
await denied(getDoc(act(driver)))
await getDoc(act(second))
await denied(getDoc(doc(second, 'camioaneSofer', key, 'registru', 'personal')))
await denied(
  setDoc(doc(driver, 'costuri', key), {
    uid: key,
    plate: key,
    amount: 1,
    category: 'Parcare',
    litres: 0,
    price: 0,
    currency: 'EUR',
    date: '2026-01-01',
    photo: '',
    at: serverTimestamp(),
  }),
)
const msg = (db) => doc(db, 'anunturi', key)
await denied(setDoc(msg(reviewer), { target: 'all', text: 'demo', at: serverTimestamp() }))
await setDoc(msg(admin), { target: key, text: 'privat', at: serverTimestamp() })
await denied(getDoc(msg(second)))
await getDocs(query(collection(driver, 'anunturi'), where('target', 'in', ['all', key])))
await setDoc(doc(msg(driver), 'citiri', key), { at: serverTimestamp() })
await denied(setDoc(doc(msg(second), 'citiri', key2), { at: serverTimestamp() }))
const settings = (db) => doc(db, 'config', 'arhiva')
await denied(setDoc(settings(admin), { years: 4 }))
await denied(setDoc(settings(reviewer), { years: 10 }))
await setDoc(settings(admin), { years: 5 })
const draft = (db) => doc(db, 'foiParcurs', id)
const saved = (db, v) => doc(draft(db), 'versiuni', v)
const next = { ...sheet, base: 'v1', version: 'v2', continut: { numar: 'TEST' } }
async function change(db, old, value) {
  const b = writeBatch(db)
  b.set(saved(db, value.version), { at: serverTimestamp(), sheet: old })
  b.set(draft(db), value)
  await b.commit()
}
await denied(setDoc(draft(driver), next))
await change(driver, sheet, next)
await getDoc(draft(driver))
await denied(getDoc(saved(driver, 'v2')))
await getDoc(saved(reviewer, 'v2'))
await denied(deleteDoc(saved(admin, 'v2')))
const restored = { ...sheet, base: 'v2', version: 'v3' }
await denied(change(reviewer, next, restored))
await change(admin, next, restored)
const fullMonth = doc(second, 'foiParcurs', key2 + '_' + luna)
let prior = { ...sheet, ownerUid: key2 }
await setDoc(fullMonth, prior)
for (let i = 2; i <= 32; i++) {
  const current = { ...prior, base: prior.version, version: 'v' + i }
  const batch = writeBatch(second)
  batch.set(doc(fullMonth, 'versiuni', current.version), { sheet: prior, at: serverTimestamp() })
  batch.set(fullMonth, current)
  await batch.commit()
  prior = current
}
const versions = collection(reviewer, 'foiParcurs', fullMonth.id, 'versiuni')
const first = await getDocs(query(versions, orderBy('at', 'desc'), limit(25)))
const rest = await getDocs(query(versions, orderBy('at', 'desc'), startAfter(first.docs.at(-1)), limit(25)))
assert.equal(first.size + rest.size, 31)
await denied(getDocs(collection(fullMonth, 'versiuni')))
await terminate(second)
await getDoc(doc(reviewer, 'foiParcurs', id))
await denied(setDoc(doc(reviewer, 'foiParcurs', id), sheet))
await setDoc(ref(driver), { uid: key, sheet: restored, state: 'Trimisă', note: '', at: serverTimestamp() })
const approval = { state: 'Aprobată', at: serverTimestamp(), approvedBy: rev }
await denied(updateDoc(ref(reviewer), { ...approval, state: 'Returnată' }))
await denied(updateDoc(ref(reviewer), { ...approval, note: 'x' }))
await denied(updateDoc(ref(driver), approval))
await updateDoc(ref(reviewer), approval)
const expected = { state: 'Aprobată', version: restored.version }
await denied(deleteDoc(draft(admin)))
await denied(move(reviewer, id, null, expected, rev))
await denied(move(driver, id, null, expected, key))
await move(admin, id, null, expected, 'boss')
assert.equal((await getDoc(draft(admin))).exists(), false)
assert.equal((await getDoc(ref(admin))).exists(), false)
await denied(getDocs(collection(driver, 'cosFoi')))
await denied(getDocs(collection(reviewer, 'cosFoi')))
const item = (await getDocs(collection(admin, 'cosFoi'))).docs.find((d) => d.data().source === id)
await move(admin, id, { id: item.id }, null, 'boss')
assert.equal((await getDoc(ref(admin))).data().state, 'Aprobată')
assert.deepEqual((await getDoc(draft(admin))).data(), restored)
console.log('Trash OK')
await denied(change(admin, restored, { ...next, base: 'v3', version: 'v4' }))
await denied(updateDoc(doc(driver, 'foiParcurs', id), { continut: { a: 1 } }))
await denied(updateDoc(doc(admin, 'users', rev), { role: 'principal', endedAt: serverTimestamp() }))
await updateDoc(doc(admin, 'users', rev), { name: 'Revizor' })
await denied(updateDoc(doc(reviewer, 'users', rev), { lastAuth: 9999999999 }))
await updateDoc(doc(admin, 'users', rev), { endedAt: serverTimestamp() })
await denied(getDoc(ref(reviewer)))
await updateDoc(doc(admin, 'users', rev), { role: 'sofer', endedAt: serverTimestamp() })
await updateDoc(doc(admin, 'users', rev), { active: false, endedAt: serverTimestamp() })
await denied(getDoc(ref(reviewer)))
await Promise.all([driver, admin, reviewer].map(terminate))
console.log('Access checks OK')
