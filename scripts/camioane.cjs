// Merge the new path into the current Firestore rules without replacing other paths.
const fs = require('node:fs')
const path = require('node:path')
const fragment = fs.readFileSync(path.join(__dirname, 'camioane.rules'), 'utf8').trimEnd()
function extend(source) {
  if (source.includes(fragment)) return source
  const root = /match\s+\/databases\/\{database\}\/documents\s*\{/g
  const matches = [...source.matchAll(root)]
  if (matches.length !== 1 || source.includes('camioaneSofer') || /match\s+\/\{[^}]+\}/.test(source))
    throw Error('Verifică manual regulile existente. Nicio modificare aplicată.')
  const i = matches[0].index + matches[0][0].length
  return source.slice(0, i) + '\n' + fragment + '\n' + source.slice(i)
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
  const content = extend(files[0].content)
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
