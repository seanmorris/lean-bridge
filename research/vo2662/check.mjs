/** Offline checks for the recorded observations. Timing changes never fail a run. */
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const dir = process.argv[2] ?? join(import.meta.dirname,'evidence')
const mode = process.argv[3] ?? 'all'
assert.ok(['all','installed','core','views'].includes(mode))
const get = file => readFileSync(join(dir,file),'utf8')
const data = name => JSON.parse(get(name+'.json'))
const tap = (name,count)=>{
  const text = get(name+'.tap')
  assert.match(text,RegExp('^# pass '+count+'$','m'))
  assert.match(text,/^# fail 0$/m)
  assert.match(text,/^# skipped 0$/m)
}
const qual = names=>names.split(' ').map(n=>'Probe.'+n)
const median = a=>a.toSorted((x,y)=>x-y)[Math.floor(a.length/2)]
if (mode==='all'||mode==='core') {
  tap('dictionaries',8)
  const {nodes,roots} = data('facts')
  const sites = roots.map(r=>r.site).sort()
  assert.equal(new Set(sites).size,23)
  assert.equal(nodes.filter(n=>n.key.head==='Probe.Chain').length,2)
  for(const prefix of ['native-library-v1','component-scalars-v1']) {
    const rows=data(prefix+'-results')
    const selected=qual('both checked first repeated second tree')
    assert.deepEqual(rows.map(r=>r.identity).sort(),sites)
    assert.deepEqual(rows.filter(r=>r.review==='selected').map(r=>r.identity),selected)
    assert.deepEqual(rows.filter(r=>r.review==='refused').map(r=>r.identity),qual('box entries phantom'))
    for (const r of rows.filter(r=>r.review==='refused')) {
      assert.match(r.diagnostic,/cycle/)
      assert.match(r.path,/instantiation\.arguments\[0\]$/)
    }
    const raw=data(prefix+'-ordinary').declarations
    assert.equal(raw.filter(d=>d.projection.status==='supported').length,9)
    assert.deepEqual(raw.map(d=>d.identity).sort(),sites)
    const fresh=data(prefix+'-replay').declarations
    assert.deepEqual(fresh.map(d=>d.identity).sort(),selected)
    for(const d of fresh) assert.deepEqual(d.projection,raw.find(o=>o.identity===d.identity).projection)
    const ir=data(prefix+'-ir')
    const type = name=>ir.types.find(t=>t.id==='lean:Probe.'+name)
    const origin = name=>type(name).source.extensions['lean-lang.org/instantiation']
    assert.deepEqual(origin('A'),origin('B'))
    assert.deepEqual(origin('TreeTag').arguments,[{kind:'named',id:'lean:Probe.Tree'}])
    assert.deepEqual(type('TreeTag').fields.map(f=>f.name),['count'])
    assert.deepEqual(type('CheckedNat').source.extensions['lean-lang.org/erased-proofs'].fields,['positive'])
  }
  const choices=data('choices')
  assert.deepEqual(choices.rows.map(r=>r.site).sort(),sites)
  for(const [key,count] of Object.entries({explicit:11,automatic:15,generated:19,separate:19}))
    assert.equal(choices.rows.filter(r=>r.choices[key].bindings).length,count)
  const profiles=data('profiles').profiles
  assert.equal(new Set(profiles.map(p=>p.id)).size,17)
  for(const p of profiles) {
    assert.equal(Object.keys(p.probes).length,7)
    for(const [name,result] of Object.entries(p.probes)) {
      if (p.id==='rust'&&name==='box') {
        assert.match(result.error,/duplicated: box/)
        assert.equal(result.syntheticPublicNameAccepted,'echoBox')
      } else assert.match(result.digest,/^[0-9a-f]{64}$/)
    }
  }
  const {measurements,negatives,sizes}=data('transport')
  assert.equal(measurements.length,28)
  assert.equal(negatives.length,24)
  for (const r of measurements) {
    const levels={spine:1,direct:2,preserved:3,transparent:2,mutual:2,pairs:3,wrappedPairs:4}[r.mode]
    assert.equal(r.maxNesting,Math.floor(r.cap/levels))
    assert.ok(negatives.some(f=>f.cap===r.cap&&f.label===r.mode+' depth '+(r.maxNesting+1)))
    assert.equal(r.samplesUs.length,15)
    assert.equal(r.medianUs,median(r.samplesUs))
    assert.ok(r.bytes>=16*r.nodes && r.allocations<=r.nodes)
    if (r.mode==='transparent') {
      const direct=measurements.find(m=>m.mode==='direct'&&m.cap===r.cap&&m.depth===r.depth)
      for(const field of ['nodes','bytes','allocations']) assert.equal(r[field],direct[field])
    }
  }
  for (const count of [1,8]) {
    const size = mode=>sizes.find(s=>s.mode===mode&&s.copies===count)
    assert.equal(size('direct').sha256,size('transparent').sha256)
    assert.ok(size('preserved').cBytes>size('direct').cBytes)
  }
  const compilation=data('compile')
  assert.equal(compilation.length,7)
  for (const c of compilation) {
    assert.equal(c.samplesMs.length,5)
    assert.equal(c.medianMs,median(c.samplesMs))
    assert.ok(c.cBytes>0)
  }
}
if (mode==='all'||mode==='views') {
  const {manifest,lifecycle,strictTypescript,benchmark,selection}=data('views')
  assert.deepEqual(manifest,JSON.parse(readFileSync(new URL('views-input.json',import.meta.url))))
  assert.match(lifecycle,/passed/)
  assert.ok(strictTypescript)
  assert.equal(selection.results.length,12)
  assert.equal(selection.materialized.leaf,1)
  assert.ok(selection.materialized.copy>selection.materialized.array)
  for(const count of [1,8,32,128]) {
    const rows=selection.results.filter(r=>r.count===count)
    assert.deepEqual(rows.map(r=>r.mode),['copy','leaves','array'])
    const sum=Array.from({length:count},(_,i)=>127-Math.floor(i*128/count)).reduce((a,b)=>a+b)
    for(const r of rows) {
      assert.equal(r.sum,String(sum))
      assert.equal(r.samplesMs.length,21)
      assert.equal(r.medianMs,median(r.samplesMs))
    }
  }
  assert.equal(benchmark.rounds,31)
  assert.equal(benchmark.size,128)
  for(const [name,samples] of Object.entries(benchmark.samplesMs))
    assert.equal(median(samples),benchmark.medianMs[name])
}
if (mode==='all'||mode==='installed') {
  tap('installed',11)
  tap('recursive',4)
  for (const group of ['generic-records','reviewed-instantiations']) {
    const c=data(group+'-c'), npm=data(group+'-npm')
    assert.equal(c.reports[0].profile,'c')
    assert.ok(c.reproducible&&npm.reproducible)
    assert.equal(c.reports[0].checks,1013)
    assert.equal(npm.checks,1010)
    assert.equal(npm.rejections,1005)
    assert.ok(npm.typescript.strict&&!npm.typescript.skipLibCheck)
    for(const r of [c.reports[0],npm])
      assert.ok(r.checks>=1000&&r.offlineInstall&&r.sourceRemovedBeforeInstallation&&r.compilerFreePath)
  }
  const npm=data('recursive-npm').runs, native=data('recursive-c-family').reports
  assert.equal(new Set(native.map(r=>r.layoutSha256)).size,1)
  assert.match(native[0].layoutSha256,/^[a-f0-9]{64}$/)
  for(const path of ['ordinary-source','reviewed-ir']) {
    const n=npm.find(r=>r.path===path)
    assert.ok(n.typescript.strict&&n.typescript.executed)
    assert.ok(n.offlineInstall&&n.compilerFreePath&&n.sourceRelocatedBeforeInstallation)
    assert.deepEqual(n.result,{checks:199675,primitives:19,rejections:46})
    for(const profile of ['c','cpp']) {
      const record=native.find(r=>r.path===path&&r.profile===profile)
      assert.ok(record.handoffRemovedBeforeExecution&&record.sourceRemovedBeforeInstallation)
      assert.ok(record.offlineInstall&&record.compilerFreePath&&record.headersRemovedBeforeExecution)
      assert.equal(record.checks,profile==='c'?1425:270)
      assert.equal(record.checks,record.sourceFreeChecks)
    }
  }
}
console.log('VO #2662 evidence checks passed ('+mode+')')
