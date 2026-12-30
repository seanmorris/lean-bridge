// Keep #2662 immutable. Make only the listed test input and observation changes
// in disposable copies of its driver. All producer imports resolve from cwd.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const lab = fileURLToPath(new URL('../../vo2662/', import.meta.url))
const output = resolve(process.argv[2])
const replace = (text, from, to) => {
  assert.equal(text.split(from).length, 2, 'probe anchor drift: '+from)
  return text.replace(from, () => to)
}
for (const variant of process.argv.slice(3)) {
  assert.ok(['a','b','reverse','import','extra','candidate'].includes(variant))
  const dir = join(output,variant)
  mkdirSync(dir)
  let source = readFileSync(join(lab,'Corpus.lean'),'utf8')
  let driver = readFileSync(join(lab,'probe.mjs'),'utf8')
  if (variant === 'import') {
    source = replace(source, 'import Portable\nopen LeanBridge.Dictionary\nnamespace Probe\n\n',
      'import Portable\nimport Unrelated\nopen LeanBridge.Dictionary\nnamespace Probe\n')
    driver = replace(driver,"const modules = []",`writeFileSync(join(work,'Unrelated.lean'),
      'namespace Unrelated\\nstructure Spare where\\n  count : Nat\\nend Unrelated\\n')
const modules = []`)
    driver = replace(driver,"['Portable', 'Corpus']","['Portable', 'Unrelated', 'Corpus']")
  }
  if (variant === 'extra') {
    source = readFileSync(new URL('Extra.lean',import.meta.url),'utf8')
    driver = replace(driver,driver.match(/^const names = .+$/m)[0],"const names = ['Probe.increment','Probe.pairs']")
    driver = replace(driver,driver.match(/^const contracts = .+$/m)[0],'const contracts = {}')
  }
  if (variant === 'reverse') {
    driver = replace(driver,'const request = createMetadataRequest',`
    selection = {...selection,exports:selection.exports.toReversed()}
    const request = createMetadataRequest`)
  }
  driver = replace(driver,'const key = profile',`save(profile+'-'+route+'-order',selection.exports)
    const key = profile`)
  driver = replace(driver,'const difference = reviewedContractDifference',`
  const { canonicalizeBindingIr } = await load('binding-ir/canonical')
  for (const [label,value] of Object.entries({ordinary,approved,reviewed:fresh.lower()})) {
    writeFileSync(join(out,profile+'-'+label+'.v3.json'),canonicalizeBindingIr(value))
  }
  writeFileSync(join(out,profile+'-source.v3.json'),canonicalizeBindingIr(JSON.parse(approval.source)))
  const difference = reviewedContractDifference`)
  writeFileSync(join(dir,'Corpus.lean'),source)
  writeFileSync(join(dir,'probe.mjs'),driver)
  execFileSync(process.execPath,[join(dir,'probe.mjs'),dir], {stdio:['ignore','ignore','inherit']})
  console.log('Replayed both profiles in '+variant)
}
