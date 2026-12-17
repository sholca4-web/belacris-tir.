import test from 'node:test'
import assert from 'node:assert/strict'
import { ask, digest, period } from '../src/groot2.js'
const day = '2026-01-02'
const sheet = (ownerUid, luna, parcurs) => ({
  id: ownerUid + luna,
  ownerUid,
  ownerName: ownerUid,
  numar: 'SV 01 ABC',
  luna,
  continut: { parcurs },
})
const d = {
  day,
  month: '2026-01',
  users: null,
  waiting: 1,
  issues: { ready: true, rows: [] },
  docs: { ready: true, rows: [] },
  assignments: [{ id: 'Nistor', truck: 'SV01ABC' }],
  sheets: [
    sheet('Nistor', '2025-12', [{ data: '31.12.25', cuUrban: '1,5' }]),
    sheet('Nistor', '2026-01', [
      { data: '01', cuExtra: '5' },
      { data: '02', liber: true },
      { data: '30', cuUrban: 400 },
      { data: '31.02', cuUrban: 250 },
      { liber: true },
    ]),
    sheet('Monoranu', '2025-12', [
      { data: '2025-12-15', cuExtra: 100 },
      { data: '30', cuUrban: 5 },
    ]),
  ],
}
test('Perioade calendaristice și intervale', () => {
  for (const [q, a, b] of [
    ['săptămâna aceasta', '2025-12-29', '2026-01-04'],
    ['luna trecută', '2025-12-01', '2025-12-31'],
    ['ultimele 90 de zile', '2025-10-05', day],
    ['31.12.2025 - 02.01.2026', '2025-12-31', day],
    ['anul acesta', '2026-01-01', '2026-12-31'],
  ])
    assert.deepEqual(period(q, day), [a, b])
  assert.equal(period('31 februarie', day), null)
})
test('Conversație și comparație între ani', () => {
  const a = ask('Câți km a parcurs Nistor săptămâna aceasta?', d)
  assert.deepEqual(a.table[1], ['Nistor', 6.5, 1, '—'])
  const b = ask('Dar Monoranu?', d, a.ctx)
  assert.equal(b.table[1][1], 5)
  assert.deepEqual(
    ask('Compară-i', d, b.ctx)
      .table.slice(1)
      .map((r) => r[1]),
    [6.5, 5],
  )
  assert.equal(ask('km Nistorr', d, a.ctx).table, undefined)
  assert.equal(
    ask('km Nistor', {
      ...d,
      users: [{ id: 'x', role: 'sofer', name: 'Nistor Ion' }],
      sheets: [{ ...d.sheets[0], ownerName: 'Nistor Paul' }],
    }).table,
    undefined,
  )
})
test('Fișa selectată, alocare, motorină, istoric, priorități', () => {
  const a = ask('aratami fisa lu Monoranu din 15 decembrie 2025', d)
  assert.equal(a.sheets.length, 1)
  assert.equal(a.date, '2025-12-15')
  assert.equal(ask('Istoric SV01ABC', d).sheets.length, 3)
  assert.match(ask('ce camion are Nistor?', d).lines[0], /SV01ABC/)
  const costs = {
    ready: true,
    rows: [10, 12, 14, 100].map((amount) => ({
      uid: 'Nistor',
      date: day,
      category: 'Motorină',
      currency: 'RON',
      amount,
      litres: 5,
    })),
  }
  assert.equal(ask('litri Nistor', { ...d, costs }).table[1][3], 20)
  assert.match(digest({ ...d, costs }).at(-1), /100 RON/)
})
