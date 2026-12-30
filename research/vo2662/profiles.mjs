/** Exercise source generators on closed slices of ordinary compiler IR. No host compilation here. */
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
const out = resolve(process.argv[2])
const load = path=>import(resolve('src',path+'.mjs'))
const {sha256} = await load('capsule/node')
const {validateBindingIr} = await load('binding-ir/contract')
const inventory = JSON.parse(readFileSync('docs/type-surface.v1.json'))
const paths = [
  'analyze/NativeExports.lean','analyze/elaborated-metadata.mjs','analyze/native-types.mjs',
  'analyze/copied-metadata-graph.mjs','analyze/semantic-model.mjs','analyze/reviewed-source.mjs',
  'analyze/reviewed-instantiation.mjs','abi/component-recursive.mjs','abi/component-recursive-abi.mjs',
  'abi/component-records.mjs','binding-ir/contract.mjs','binding-ir/companions.mjs',
  'build/component-recursive-lean.mjs','build/component-recursive-adapters.mjs',
  'build/native-model.mjs','backends/c/native-graph-adapters.mjs','backends/c/copied-graph-layout.mjs',
  'release/component-recursive-codec.mjs','release/component-package-receipt.mjs',
  'release/package-set-receipt.mjs','release/native-c-family.mjs','release/php-wasm-copied-package.mjs'
]
function generator(id) {
  if (/^(browser|node)-/.test(id)) return ['javascript/generate','generateJavaScriptPackage']
  if (id==='c') return ['c/graph-package','generateCopiedGraphPackage',['c']]
  if (id==='wit-wasi') return ['wit/copied-graph-model','compileCopiedWitGraphModel']
  if (id==='kotlin') return ['jvm/copied-graph-kotlin','generateCopiedKotlinGraphValues']
  const dir=id==='java' ? 'jvm' : id.startsWith('php-') ? 'php' : id
  const argument=dir==='perl' ? 'LeanBridge::Probe' : id==='php-wasm' ? {integerBits:32,wordBits:32} : undefined
  return [dir+'/copied-graph-values','generateCopied'+dir[0].toUpperCase()+dir.slice(1)+'GraphValues',argument]
}
const read = file=>JSON.parse(readFileSync(join(out,file+'.json')))
const profiles = []
for(const {id,context,wordBits} of inventory.profiles) {
  const [path,entry,argument] = generator(id)
  const file = 'backends/'+path
  paths.push(file+'.mjs')
  const generate = (await load(file))[entry]
  assert.equal(typeof generate,'function')
  const source = path.startsWith('javascript/')?'component-scalars-v1':'native-library-v1'
  const ir = read(source+'-ir'), results = read(source+'-results')
  const probes = {}
  for(const group of ['both','first second','box','phantom','checked','entries','tree']) {
    const selections = group.split(' ').map(name=>'Probe.'+name)
    const ids = new Set(results.filter(r=>selections.includes(r.identity)).flatMap(r=>r.types))
    const slice = {...ir,types:ir.types.filter(t=>ids.has(t.id)),
      declarations:ir.declarations.filter(d=>selections.includes(d.source.declaration))}
    assert.equal(slice.declarations.length,selections.length)
    validateBindingIr(slice)
    let model
    try { model = generate(structuredClone(slice),argument) }
    catch(error) {
      // Check that it is the function spelling, not the recursive TreeBox payload.
      if (id!=='rust'||group!=='box'||!error.message.endsWith('duplicated: box')) throw error
      const renamed = structuredClone(slice)
      renamed.declarations[0].name = 'echoBox'
      validateBindingIr(renamed)
      generate(renamed,argument)
      probes[group] = {error:error.message,syntheticPublicNameAccepted:'echoBox'}
      continue
    }
    const sources = Object.values(model.files??model).filter(value=>typeof value==='string')
    assert.ok(sources.length)
    const again = generate(structuredClone(slice),argument)
    assert.deepEqual(Object.values(again.files??again).filter(v=>typeof v==="string"),sources)
    probes[group] = {strings:sources.length,digest:sha256(JSON.stringify(sources))}
  }
  const scopes = Object.fromEntries(inventory.paths.map(route=>[route,inventory.observations
    .filter(o=>o.profiles.includes(id)&&o.path===route&&o.shapes.some(s=>s==='generic'||s==='recursive'))
    .map(o=>o.id)]))
  profiles.push({id,context,wordBits,source,entry,file:file+'.mjs',scopes,probes})
}
assert.equal(new Set(profiles.map(p=>p.id)).size,17)
const sourceFiles = Object.fromEntries([...new Set(paths)].sort().map(path=>['src/'+path,sha256(readFileSync('src/'+path))]))
console.log(JSON.stringify({inventory:inventory.contractVersion,profiles,sourceFiles},null,2))
