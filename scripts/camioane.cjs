// Merge the new path into the current Firestore rules without replacing other paths.
const fs = require('node:fs')
const path = require('node:path')
const fragment = fs.readFileSync(path.join(__dirname, 'camioane.rules'), 'utf8').trimEnd()
// Keep offsets identical to the original, including comments and string literals.
function codeOnly(source) {
  return source.replace(/\/\/[^\n\r]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, (token) =>
    (token.startsWith('/') ? ' ' : 'x').repeat(token.length),
  )
}
function registry(source) {
  const code = codeOnly(source)
  const roots = [...code.matchAll(/\bmatch\s+\/databases\/\{([A-Za-z_]\w*)\}\/documents\s*\{/g)]
  if (roots.length !== 1) throw Error('Structura bazei Firestore nu este recunoscută. Publicarea s-a oprit.')
  const [root] = roots
  const block = fragment.replaceAll('$(database)', () => '$(' + root[1] + ')')
  const insertAt = root.index + root[0].length
  // Firestore combines matching grants with OR. A blanket denial never grants access.
  const denyOnly = /\bmatch\s+\/\{\w+(?:=\*\*)?\}\s*\{\s*(?:allow\s+[a-z,\s]+:\s*if\s+false\s*;\s*)+\}/g
  const remaining = code.replace(denyOnly, '')
  if (/\bmatch\s+\/\{/.test(remaining))
    throw Error('Regulă generală Firestore cu acces posibil la documente. Publicarea s-a oprit.')
  const existing = [...code.matchAll(/\bmatch\s+\/camioaneSofer\b/g)]
  if (existing.length) {
    if (existing.length === 1 && source.slice(insertAt).startsWith('\n' + block + '\n')) return source
    throw Error('Există deja reguli diferite pentru camioaneSofer. Publicarea s-a oprit.')
  }
  return source.slice(0, insertAt) + '\n' + block + '\n' + source.slice(insertAt)
}
function extend(source) {
  const withRegistry = registry(source)
  const code = codeOnly(withRegistry)
  const root = code.match(/\bmatch\s+\/databases\/\{([A-Za-z_]\w*)\}\/documents\s*\{/)
  const base = fragment.replaceAll('$(database)', () => '$(' + root[1] + ')')
  const extra = fs
    .readFileSync(path.join(__dirname, 'legacy.rules'), 'utf8')
    .trimEnd()
    .replaceAll('$(database)', () => '$(' + root[1] + ')')
  const pos = withRegistry.indexOf(base, root.index) + base.length
  if (withRegistry.slice(pos).startsWith('\n' + extra + '\n')) return withRegistry
  if (/\b(?:alocariV2|incidenteV2|validariV2|jurnalV2|fleetRoleV2)\b/.test(code))
    throw Error('Există reguli de flotă diferite. Publicarea s-a oprit.')
  return withRegistry.slice(0, pos) + '\n' + extra + withRegistry.slice(pos)
}
function policy(source, uid) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw Error('UID invalid')
  const read = (name) => fs.readFileSync(path.join(__dirname, name + '.rules'), 'utf8').trimEnd()
  const result = read('access')
    .replace('OWNER_UID', uid)
    .replace('    // REGISTRY', () =>
      fragment.replace('return request.auth != null', "return fleetRoleV2('sofer')"),
    )
    .replace('    // FLEET', () => read('flota') + '\n' + read('central'))
  if (
    source.trimEnd() === read('access-v4').replace('OWNER_UID', uid) ||
    source.trimEnd() === read('access-v3').replace('OWNER_UID', uid) ||
    source.trimEnd() === read('access-v2').replace('OWNER_UID', uid) ||
    result === source.trimEnd() ||
    source.trimEnd() === read('access-v1').replace('OWNER_UID', uid)
  )
    return result
  const old = codeOnly(extend(source))
  const paths = [...old.matchAll(/\bmatch\s+\/([^\s/]+)/g)].map((m) => m[1])
  if (
    !paths.includes('users') ||
    !paths.includes('foiParcurs') ||
    paths.some(
      (n) =>
        ![
          'databases',
          'users',
          'foiParcurs',
          'camioaneSofer',
          'fisier',
          'alocariV2',
          'incidenteV2',
          'validariV2',
          'jurnalV2',
        ].includes(n) && !n.startsWith('{'),
    )
  )
    throw Error('Colecții necunoscute. Verifică regulile existente.')
  return result
}
async function owner(lib, project, account) {
  const email = process.env.BELACRIS_OWNER
  if (!email || account.user.email.toLowerCase() !== email)
    throw Error('Conectează-te în Firebase CLI cu adresa principală.')
  const { Client } = require(lib + '/apiv2')
  const client = (urlPrefix) => new Client({ apiVersion: 'v1', auth: true, urlPrefix })
  const opts = { skipLog: { body: true, resBody: true, queryParams: true } }
  const lookup = await client('https://identitytoolkit.googleapis.com').post(
    'projects/' + project + '/accounts:lookup',
    { email: [email] },
    opts,
  )
  const user = lookup.body.users?.[0]
  if (!user || user.disabled || user.email.toLowerCase() !== email)
    throw Error('Contul indicat lipsește sau este dezactivat în Firebase Authentication.')
  const uid = user.localId
  const db = client('https://firestore.googleapis.com')
  const base = 'projects/' + project + '/databases/(default)/documents'
  const query = async (fieldFilter) =>
    (
      await db.post(
        base + ':runQuery',
        { structuredQuery: { from: [{ collectionId: 'users' }], where: { fieldFilter } } },
        opts,
      )
    ).body.flatMap((r) => (r.document ? [r.document] : []))
  const existing = await query({
    field: { fieldPath: 'role' },
    op: 'EQUAL',
    value: { stringValue: 'principal' },
  })
  const name = base + '/users/' + uid
  if (existing.some((d) => d.name !== name))
    throw Error('Există alt administrator principal. Transfer oprit.')
  const [profile] = await query({
    field: { fieldPath: '__name__' },
    op: 'EQUAL',
    value: { referenceValue: name },
  })
  return {
    uid,
    activate: async () => {
      if (profile?.fields.role?.stringValue === 'principal' && profile.fields.active?.booleanValue) return
      const fields = { role: { stringValue: 'principal' }, active: { booleanValue: true } }
      if (!profile) fields.name = { stringValue: 'Administrator principal' }
      await db.post(
        base + ':commit',
        {
          writes: [
            {
              update: { name, fields },
              updateMask: { fieldPaths: Object.keys(fields) },
              currentDocument: profile ? { updateTime: profile.updateTime } : { exists: false },
            },
          ],
        },
        opts,
      )
    },
  }
}

async function publish() {
  const project = 'jarvis-f8677'
  const lib = path.resolve(process.argv[2], 'node_modules/firebase-tools/lib')
  const auth = require(lib + '/auth')
  const rules = require(lib + '/gcp/rules')
  const options = { project }
  const account = auth.getGlobalDefaultAccount()
  if (!account) throw Error('Conectează-te la Firebase.')
  auth.setActiveAccount(options, account)
  await require(lib + '/requireAuth').requireAuth(options)
  const current = async () =>
    (await rules.listAllReleases(project)).find(
      (r) => r.name === 'projects/' + project + '/releases/cloud.firestore',
    )?.rulesetName
  const previous = await current()
  if (!previous) throw Error('Lipsesc regulile Firestore.')
  const files = await rules.getRulesetContent(previous)
  if (files.length !== 1) throw Error('Verifică fișierele Firestore.')
  const target = await owner(lib, project, account)
  let content
  try {
    content = policy(files[0].content, target.uid)
  } catch (error) {
    // Diagnostic outside the repo. No user documents or credentials are read.
    const report = path.resolve(__dirname, '../../firestore-review.rules')
    fs.writeFileSync(report, files[0].content, { mode: 0o600 })
    console.error('Regulile curente au fost salvate pentru verificare în', report)
    throw error
  }
  if (content === files[0].content.trimEnd()) return target.activate()
  const next = await rules.createRuleset(project, [{ name: files[0].name, content }])
  if ((await current()) !== previous) throw Error('Regulile s-au schimbat. Reîncearcă.')
  console.log('Versiune anterioară Firestore:', previous)
  await rules.updateRelease(project, next, 'cloud.firestore')
  await target.activate()
  console.log('Acces principal activat.')
}
if (require.main === module)
  publish().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
module.exports = { extend, policy }
