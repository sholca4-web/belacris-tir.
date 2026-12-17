import test from 'node:test'
import assert from 'node:assert/strict'
import { answer } from '../src/groot.js'
const fuel = {
  date: '2026-03-01',
  plate: 'AA 12',
  litres: 25,
  amount: 180,
  currency: 'RON',
  category: 'Motorină',
}
const data = {
  month: '2026-03',
  day: '2026-03-01',
  users: [{ name: 'Ion', role: 'sofer', active: true, id: 'a' }],
  sheets: [
    {
      luna: '2026-03',
      ownerUid: 'a',
      numar: 'AA12',
      continut: { parcurs: [{ cuExtra: '100', data: '2026-03-01' }] },
    },
  ],
  costs: { ready: true, rows: [fuel, { ...fuel, archived: true }] },
  docs: {
    ready: true,
    rows: [
      { expiry: '2026-03-31', category: 'RCA', plate: 'AA12' },
      { expiry: '2026-04-01', category: 'ITP' },
    ],
  },
}
test('Groot verifică termenele, foile și consumul local', () => {
  assert.match(answer('Ce documente expiră?', data)[1], /RCA/)
  assert.equal(answer('termene', data).length, 2)
  assert.match(answer('consum', data)[1], /25 l\/100 km/)
  assert.match(answer('cheltuieli', data).at(-1), /180 RON/)
  assert.match(answer('Șoferi fără foi', data)[0], /· 0$/)
  assert.match(answer('verifică foile', data)[0], /1 din 1/)
})
test('Groot nu inventează date și nu execută acțiuni', () => {
  assert.match(answer('caută pe internet', data)[0], /doar consulta/)
  assert.match(answer('șterge foile', data)[0], /doar consulta/)
  assert.match(answer('cheltuieli', { ...data, costs: null })[0], /Deschide/)
  assert.match(answer('bonuri duplicate', { ...data, costs: { ready: true, rows: [fuel, fuel] } })[1], /^2 ×/)
})
test('administratorul secundar poate analiza foile, fără lista utilizatorilor', () => {
  const limited = { ...data, users: null }
  assert.match(answer('Șoferi fără foi', limited)[0], /administratorului principal/)
  assert.match(answer('raport lunar', limited)[0], /100 km/)
})
