// Run in an isolated source archive with the matching Lean and runtime tools.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const dir = resolve(process.argv[2])
const load = path => import(resolve(path+'.mjs'))
const { validateOwnedAggregateBindingIr, validateBindingIr } = await load('src/binding-ir/contract')
const { canonicalizeJsonValue, canonicalizeBindingIr } = await load('src/binding-ir/canonical')
const { ownedCheckedRecordJavaScriptSelection: select } = await load('tests/helpers/owned-checked-record-javascript-fixture')
const hash = p => createHash('sha256').update(readFileSync(p)).digest('hex')
const run = (cmd,...args) => execFileSync(cmd,args,{encoding:'utf8'}).trim()
const files = list => Object.fromEntries(list.map(path=>[path,hash(path)]))
const sources = [
  'lean-toolchain','package-lock.json','flake.lock','src/analyze/NativeExports.lean',
  'src/analyze/reviewed-source.mjs','src/analyze/semantic-model.mjs','src/binding-ir/contract.mjs',
  'src/binding-ir/canonical.mjs','src/release/package-set-receipt.mjs',
  'src/release/component-package-receipt.mjs','tests/generic-records.test.mjs',
  'tests/reviewed-instantiations.test.mjs','tests/recursive-checked-records.test.mjs',
  'tests/helpers/generic-record-packages.mjs','tests/helpers/owned-checked-record-javascript-fixture.mjs',
  'tests/fixtures/onboarding/generic-records/GenericRecords.lean',
  'integrations/dictionaries/binding-check.mjs','integrations/dictionaries/Portable.lean',
  'docs/evidence/generic-records-source-history-20261007.json',
  'docs/evidence/generic-record-npm-closure-source-history-20261009.json',
  'docs/evidence/generic-record-array-rollout-source-history-20261009.json',
  'docs/evidence/reviewed-instantiation-source-history-20261008.json'
]
const base = '407abaf19be0058932e3e95365ab5f16056d6757'
const candidate = '3f88cb9e38f60e6c6096464a1e2d04259b933792'
const git = (...args) => run('git','-C',process.env.REPO,...args)
const legacy = process.env.LEGACY
const revision = readFileSync(join(legacy,'REVISION'),'utf8').trim()
assert.equal(revision,'81450fe272c95734ad3852318706a1ff4cd3f83d')
const candidateChanged = git('diff','--name-only',base,candidate).split('\n')
assert.ok(candidateChanged.every(p=>!sources.includes(p)))
for (const p of sources) {
  assert.equal(run('git','hash-object','--no-filters',p), git('rev-parse',base+':'+p),p)
}
mkdirSync(dir)
const pins = { version:1,base,candidate,candidateChanged,legacy:revision,
  node:process.version,npm:run('npm','--version'),tsc:run('node_modules/.bin/tsc','-v'),
  cc:run('cc','--version').split('\n')[0],lean:run('lean','--version'),
  leanCompilerSha256:hash(process.env.LEAN_BRIDGE_LEAN),
  runtime:Object.fromEntries(['main.mjs','main.wasm'].map(p=>[p,hash(join(process.env.LEAN_BRIDGE_LAKE_RUNTIME_ROOT,p))])),
  legacyInventory:hash(join(legacy,'SHA256SUMS')),sources:files(sources)}
writeFileSync(join(dir,'pins.json'),JSON.stringify(pins,null,2)+'\n')
copyFileSync(join(legacy,'SHA256SUMS'),join(dir,'legacy.sha256'))
for(const name of ['default-ordinary','default-reviewed','matched-default-typed','matched-default-views']) {
  const file=name+'-receipt.json'
  copyFileSync(join(legacy,'receipts',file),join(dir,file))
}
for(const scope of ['full','result-only']) {
  const docs=['ordinary','reviewed'].map(mode=>select(mode+'-'+scope).reviewedIr)
  assert.deepEqual(docs[0],docs[1])
  const bytes=canonicalizeJsonValue(validateOwnedAggregateBindingIr(docs[0]))
  assert.throws(()=>validateBindingIr(docs[0]),/schemaVersion/)
  assert.ok(docs[0].types.some(t=>t.representation==='owned'))
  writeFileSync(join(dir,'owned-'+scope+'.v4.json'),bytes)
}
for(const profile of ['component-scalars-v1','native-library-v1']) {
  const ir=JSON.parse(readFileSync(join(process.argv[3],profile+'-ir.json')))
  assert.equal(canonicalizeBindingIr(validateBindingIr(ir)),readFileSync(join(process.argv[3],profile+'-ordinary.v3.json'),'utf8'))
  assert.throws(()=>validateOwnedAggregateBindingIr(ir))
}
console.log('Pinned source, tools, legacy receipts and versioned readers')
