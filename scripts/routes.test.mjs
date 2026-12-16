import test from 'node:test'
import assert from 'node:assert/strict'
import { summary, departure } from '../src/routes.js'
const route = {
  data: '2026-03-14',
  kmPlecare: '10',
  kmSosire: '40',
  localitatePlecare: 'A',
  localitateSosire: 'B',
  cuUrban: '10,5',
  faraExtra: '19.5',
}
const sheet = { numar: 'AB01ABC', sofer: 'Test', parcurs: [route, { liber: true }, {}] }
test('preia sosirea, sărind zilele libere și rândurile goale', () => {
  assert.deepEqual(departure(sheet.parcurs, 3), { kmPlecare: '40', localitatePlecare: 'B', locPlecare: '' })
})
test('totaluri mixte și zile libere', () => {
  const s = summary(sheet)
  assert.equal(s.count, 1)
  assert.equal(s.days.get('14.03.2026'), 30)
  assert.equal(s.total, 30)
  assert.deepEqual(s.warnings, [])
})
test('diferențe și valori nevalide', () => {
  for (const bad of [
    { kmSosire: '41' },
    { kmPlecare: '45' },
    { cuUrban: 'abc' },
    { data: '' },
    { kmPlecare: '-5' },
  ])
    assert.ok(summary({ ...sheet, parcurs: [{ ...route, ...bad }] }).warnings.length)
})
