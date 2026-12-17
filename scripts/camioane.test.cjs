const test = require('node:test')
const assert = require('node:assert/strict')
const { extend } = require('./camioane.cjs')
const wrap = (body, name = 'database') =>
  "rules_version = '2';\nservice cloud.firestore { match /databases/{" +
  name +
  '}/documents {\n' +
  body +
  '\n} }'
const deny = 'match /{document=**} { // fallback\n allow read, write: if false; }'
const other = 'match /users/{uid} {allow read: if request.auth.uid == uid;}'
test('păstrează regulile și refuzul implicit, fără duplicare', () => {
  for (const db of ['database', 'db']) {
    const source = wrap(other + '\n' + deny, db)
    const result = extend(source)
    assert.ok(result.includes(other + '\n' + deny))
    assert.ok(result.includes('$(' + db + ')/documents/users'))
    assert.equal(extend(result), result)
  }
})
test('ignoră exemplele comentate', () => {
  const source = wrap('// match /{all=**} { allow read: if true; }\n' + other)
  assert.ok(extend(source).includes('camioaneSofer'))
})
test('nu permite reguli generale active sau conflicte', () => {
  for (const body of [
    'match /{all=**} {allow read, write: if true;}',
    'match /{all=**} {allow read: if false;allow write: if request.auth!=null;}',
    'match /{collection}/{id}/registru/{item} {allow read: if true;}',
    'match /camioaneSofer/{id} {allow read: if true;}',
  ]) {
    assert.throws(() => extend(wrap(deny + '\n' + body)))
  }
  assert.throws(() => extend(''))
})
test('migrare acces principal din ambele versiuni ale registrului', () => {
  const { policy } = require('./camioane.cjs')
  const base = wrap(other + '\nmatch /foiParcurs/{id} {}\n' + deny)
  const next = policy(base, 'boss')
  const previous = require('node:fs')
    .readFileSync(require('node:path').join(__dirname, 'access-v1.rules'), 'utf8')
    .replace('OWNER_UID', 'boss')
  assert.equal(policy(previous, 'boss'), next)
  assert.throws(() => policy(previous, 'other'))
  assert.equal(policy(extend(base), 'boss'), next)
  assert.equal(policy(next, 'boss'), next)
  assert.throws(() => policy(next, 'alt'))
  assert.throws(() => policy(wrap(other + '\nmatch /foiParcurs/{id} {} match /extra/{id} {}'), 'boss'))
})
test('actualizează și versiunea cu gestionarea sesiunilor pentru același titular', () => {
  const { policy } = require('./camioane.cjs')
  const prev = require('node:fs')
    .readFileSync(require('node:path').join(__dirname, 'access-v2.rules'), 'utf8')
    .replace('OWNER_UID', 'boss')
  const rules = policy(prev, 'boss')
  assert.ok(rules.includes('match /vehicule/{plate}'))
  assert.ok(rules.includes('match /foiParcurs/{id}/versiuni'))
  assert.throws(() => policy(prev, 'other'))
})
test('migrare din registrul central fără schimbarea administratorului', () => {
  const { policy } = require('./camioane.cjs')
  const prev = require('node:fs')
    .readFileSync(require('node:path').join(__dirname, 'access-v3.rules'), 'utf8')
    .replace('OWNER_UID', 'boss')
  const result = policy(prev, 'boss')
  assert.ok(result.includes('match /config/arhiva'))
  assert.equal(policy(result, 'boss'), result)
  assert.throws(() => policy(prev, 'other'))
})
test('coșul de gunoi păstrează administratorul principal al arhivei', () => {
  const { policy } = require('./camioane.cjs')
  const prev = require('node:fs')
    .readFileSync(require('node:path').join(__dirname, 'access-v4.rules'), 'utf8')
    .replace('OWNER_UID', 'boss')
  const result = policy(prev, 'boss')
  assert.ok(result.includes('match /cosFoi/{key}'))
  assert.equal(policy(result, 'boss'), result)
  assert.throws(() => policy(prev, 'other'))
})
