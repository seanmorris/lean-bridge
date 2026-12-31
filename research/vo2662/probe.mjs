/** Execute in the pinned engine root. All build products go in a fresh directory. */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, copyFileSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const load = path => import(resolve('src', path + '.mjs'))
const { createMetadataRequest, identifyLeanInterface } = await load('analyze/elaborated-metadata')
const { createElaboratedSemanticModel } = await load('analyze/semantic-model')
const { reviewedSourceSelection, reviewedContractDifference } = await load('analyze/reviewed-source')
const { canonicalJson, sha256 } = await load('capsule/node')
const { hashBindingIr } = await load('binding-ir/canonical')
const out = resolve(process.argv[2])
const work = mkdtempSync(join(tmpdir(), 'probe-'))
const compiler = resolve('src/analyze/NativeExports.lean')
const lean = join(execFileSync('lean', ['--print-prefix'], {encoding:'utf8'}).trim(), 'bin/lean')
const durations = {}
function run(label, ...args) {
  const start = performance.now()
  const result = execFileSync(lean, args, { cwd:work, env:{...process.env, LEAN_PATH:work},
    encoding:'utf8', maxBuffer:16 << 20 })
  durations[label] = performance.now() - start
  return result
}
copyFileSync('integrations/dictionaries/Portable.lean', join(work, 'Portable.lean'))
copyFileSync(new URL('Corpus.lean', import.meta.url), join(work, 'Corpus.lean'))
const modules = []
for (const name of ['Portable', 'Corpus']) {
  run(name, '-o', name+'.olean', name+'.lean')
  modules.push({name, sourcePath:name+'.lean', sourceSha256:sha256(readFileSync(join(work, name+'.lean'))),
    interfaceSha256:(await identifyLeanInterface(join(work, name+'.olean'))).interfaceSha256})
}
const context = { toolchain:readFileSync('lean-toolchain','utf8').trim(), modules,
  leanCompilerSha256:sha256(readFileSync(lean)), extractorSha256:sha256(readFileSync(compiler)) }
const names = 'natChain textChain directChain outline tree entries Nested.nested box phantom both left right inherited first second repeated ambiguous bare hidden checked unchecked nestedChecked indexed'.split(' ').map(x=>'Probe.'+x)
const site = {ownership:'copy', lifetime:null}
const contracts = {'Probe.checked':{parameters:[{...site,refinement:{constructor:'Probe.accept'}}],result:site}}
const component = {id:'probe@1.0.0',name:'probe',version:'1.0.0'}
const save = (key, value) => writeFileSync(join(out,key+'.json'), canonicalJson(value))
const review = document => {
  // Replay the public signature only. Compiler-only attestations cannot be authored.
  document = structuredClone(document)
  for (const p of document.producers) p.extensions = {}
  for (const d of document.declarations) {
    for (const name of ['parameter-names','source-position','theorem-references','export-contract'])
      delete d.source.extensions['lean-lang.org/'+name]
  }
  const source = canonicalJson(document)
  return {schemaVersion:1,path:'api.binding-ir.json',source,sourceSha256:sha256(source),semanticSha256:hashBindingIr(document)}
}
for (const profile of ['native-library-v1','component-scalars-v1']) {
  function extract(route, selection, approval) {
    const request = createMetadataRequest({profile, modules:modules.map(m=>m.name), exportModules:['Corpus'],
      resources:[], arities:[], ...selection}, {...context, ...(approval ? {reviewedBindingIrSha256:sha256(canonicalJson(approval))} : {})})
    const key = profile+'-'+route
    const path = join(work,'request.json')
    writeFileSync(path,canonicalJson(request))
    const report = run(key, '--run',compiler,'--metadata',path)
    const metadata = JSON.parse(report)
    const declarations = metadata.modules.flatMap(m=>m.declarations).filter(d=>d.selected)
    assert.deepEqual(declarations.map(d=>d.identity).sort(),selection.exports.toSorted())
    save(key, {request,reportSha256:sha256(report),declarations,diagnostics:metadata.diagnostics})
    const lower = include => createElaboratedSemanticModel({metadata,request,component,include,elaborationSha256:sha256(report)}).document
    return {declarations, lower}
  }
  const {declarations,lower} = extract('ordinary',{exports:names,contracts})
  const rows = [], admitted = []
  for (const {identity,projection:p} of declarations) {
    const row = {identity,ordinary:p.status,review:'no supported signature'}
    rows.push(row)
    if (p.status==='unsupported') {
      row.reason = p.reason
      row.diagnostic = p.expression
      continue
    }
    const document = lower([identity])
    row.types = document.types.map(t=>t.id)
    try {
      const choices = reviewedSourceSelection(review(document))
      assert.deepEqual(choices.exports,[identity])
      admitted.push(identity)
      row.review = 'selected'
    } catch (error) {
      if (!error.details?.path) throw error
      row.review = 'refused'
      row.path = error.details.path
      row.diagnostic = error.message
    }
  }
  const ordinary = lower()
  save(profile+'-ir',ordinary)
  save(profile+'-results',rows)
  const approved = lower(admitted)
  const approval = review(approved)
  const fresh = extract('replay',reviewedSourceSelection(approval),approval)
  assert.ok(fresh.declarations.every(d=>d.projection.status==='supported'))
  const difference = reviewedContractDifference(JSON.parse(approval.source),fresh.lower())
  assert.equal(difference,null)
  console.table(rows.map(r=>[r.identity,r.ordinary,r.review,r.diagnostic?.slice(0,90)]))
}
save('compiler-ms',durations)
