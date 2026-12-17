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
await terminate(second)
await getDoc(doc(reviewer, 'foiParcurs', id))
await denied(setDoc(doc(reviewer, 'foiParcurs', id), sheet))
await setDoc(ref(driver), { uid: key, sheet, state: 'Trimisă', note: '', at: serverTimestamp() })
const approval = { state: 'Aprobată', at: serverTimestamp(), approvedBy: rev }
await denied(updateDoc(ref(reviewer), { ...approval, state: 'Returnată' }))
await denied(updateDoc(ref(reviewer), { ...approval, note: 'x' }))
await denied(updateDoc(ref(driver), approval))
await updateDoc(ref(reviewer), approval)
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
