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
    .readFileSync(path.join(__dirname, 'flota.rules'), 'utf8')
    .trimEnd()
    .replaceAll('$(database)', () => '$(' + root[1] + ')')
  const pos = withRegistry.indexOf(base, root.index) + base.length
  if (withRegistry.slice(pos).startsWith('\n' + extra + '\n')) return withRegistry
  if (/\b(?:alocariV2|incidenteV2|validariV2|jurnalV2|fleetRoleV2)\b/.test(code))
    throw Error('Există reguli de flotă diferite. Publicarea s-a oprit.')
  return withRegistry.slice(0, pos) + '\n' + extra + withRegistry.slice(pos)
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
  let content
  try {
    content = extend(files[0].content)
  } catch (error) {
    // Diagnostic outside the repo. No user documents or credentials are read.
    const report = path.resolve(__dirname, '../../firestore-review.rules')
    fs.writeFileSync(report, files[0].content, { mode: 0o600 })
    console.error('Regulile curente au fost salvate pentru verificare în', report)
    throw error
  }
  if (content === files[0].content) return
  const next = await rules.createRuleset(project, [{ name: files[0].name, content }])
  if ((await current()) !== previous) throw Error('Regulile s-au schimbat. Reîncearcă.')
  console.log('Versiune anterioară Firestore:', previous)
  await rules.updateRelease(project, next, 'cloud.firestore')
  console.log('Registrul personal al șoferului este configurat.')
}
if (require.main === module)
  publish().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
module.exports = { extend }
