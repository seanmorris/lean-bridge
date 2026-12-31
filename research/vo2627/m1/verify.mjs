import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { signature } from './signature.mjs'
const home=fileURLToPath(new URL('.',import.meta.url))
const history=resolve(home,'../../vo2662/evidence')
const frozen=join(home,'v1')
const root=process.argv[2]?resolve(process.argv[2]):frozen
const read=p=>readFileSync(join(root,p),'utf8')
const get=p=>JSON.parse(read(p))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const list=dir=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
  .map(e=>join(e.parentPath,e.name).slice(dir.length+1)).sort()
const ids=['both','checked','first','repeated','second','tree']
const refused={box:'TreeBox',entries:'TreeEntries',phantom:'TreeTag'}
const hashKey='lean-lang.org/elaboration-sha256'
const digest=get('corpus-digests.json')
assert.deepEqual(digest.a,digest.b)
assert.deepEqual(digest.a,digest.candidate)
for(const profile of ['native-library-v1','component-scalars-v1']) {
  const prior=label=>readFileSync(join(history,profile+'-'+label+'.json'),'utf8')
  for(const name of ['ordinary','replay','results','ir']) assert.equal(sha(prior(name)),digest.a[profile+'-'+name+'.json'])
  const rows=JSON.parse(prior('results'))
  assert.equal(rows.length,23)
  assert.equal(new Set(rows.map(r=>r.identity)).size,23)
  assert.deepEqual(rows.filter(r=>r.ordinary==='supported').map(r=>r.identity.slice(6)).sort(),[...ids,...Object.keys(refused)].sort())
  assert.deepEqual(rows.filter(r=>r.review==='selected').map(r=>r.identity.slice(6)).sort(),ids)
  assert.equal(rows.filter(r=>r.review==='refused').length,3)
  for(const [name,type] of Object.entries(refused)) {
    const row=rows.find(r=>r.identity==='Probe.'+name)
    assert.equal(row.path,'lean:Probe.'+type+'.source.extensions.lean-lang.org/instantiation.arguments[0]')
    assert.match(row.diagnostic,/cannot form a cycle$/)
  }
  const corpus=label=>get('corpus/'+profile+'-'+label+'.v3.json')
  const ir=corpus('ordinary')
  assert.deepEqual(ir,JSON.parse(prior('ir')))
  const type=name=>ir.types.find(t=>t.name===name)
  const decl=name=>ir.declarations.find(d=>d.name===name)
  const origin=t=>t.source.extensions['lean-lang.org/instantiation']
  for(const [name,alias] of [['first','A'],['second','B']]) {
    assert.equal(decl(name).result.type.id,'lean:Probe.'+alias)
    assert.equal(type(alias).id,decl(name).parameters[0].type.id)
    assert.deepEqual(origin(type(alias)),{structure:'Probe.Box',arguments:[{kind:'primitive',name:'nat'}]})
  }
  assert.equal(origin(type('TreeTag')).arguments[0].id,'lean:Probe.Tree')
  assert.deepEqual(type('TreeTag').fields.map(f=>f.name),['count'])
  assert.equal(decl('checked').source.extensions['lean-lang.org/refinements'].parameters[0].constructor,'Probe.accept')
  assert.deepEqual(type('CheckedNat').fields.map(f=>f.name),['item','count'])
  assert.deepEqual(decl('repeated').result.type.arguments.map(t=>t.id),['lean:Probe.A','lean:Probe.A'])
  assert.deepEqual(corpus('reviewed').declarations.map(d=>d.name).sort(),ids)
  const approved=corpus('approved'),reviewed=corpus('reviewed')
  for(const d of [approved,reviewed]) delete d.producers[0].extensions[hashKey]
  assert.deepEqual(approved,reviewed)
  for(const action of ['ordinary','replay']) {
    const original=JSON.parse(prior(action))
    const rev=get('reverse-'+profile+'-'+action+'.json')
    assert.deepEqual(rev.request.exports,original.request.exports.toReversed())
    assert.deepEqual(get('import-'+profile+'-'+action+'.json').request.modules,['Portable','Unrelated','Corpus'])
  }
  for(const route of ['ordinary','reviewed']) {
    const d=get('additional/'+profile+'-'+route+'.v3.json')
    const parent=d.types.find(t=>t.name==='NatChild').fields[0]
    assert.equal(parent.name,'toBase')
    assert.equal(parent.type.id,'lean:Probe.NatBase')
    const pairs=d.declarations.find(t=>t.name==='pairs')
    assert.equal(pairs.result.ownership,'copy')
    assert.deepEqual(pairs.result.type,{kind:'apply',constructor:'array',arguments:[{kind:'apply',constructor:'tuple',
      arguments:[{kind:'primitive',name:'string'},{kind:'primitive',name:'nat'}]}]})
  }
  console.log(profile,'23 sites, 9 projections, 6 reviews, 3 exact cycle paths and 2 additional controls')
}
const pins=get('control/pins.json')
assert.equal(pins.base,'407abaf19be0058932e3e95365ab5f16056d6757')
assert.equal(pins.candidate,'3f88cb9e38f60e6c6096464a1e2d04259b933792')
assert.equal(sha(read('control/legacy.sha256')),pins.legacyInventory)
for(const mode of ['ordinary','reviewed']) {
  const ticket='ticket/'+mode+'/'
  const bytes=read(ticket+'binding.v4.json')
  assert.equal(sha(bytes),get(ticket+'binding-manifest.json').bindingIrSha256)
  const abi=get(ticket+'private-abi.json')
  assert.equal(abi.version,12)
  assert.deepEqual(abi.layout.native.model.bindingIr,JSON.parse(bytes))
  for(const host of ['npm','c']) {
    const dir=mode+'/'+host+'/'
    const report=read(dir+'consumer.json')
    const prior=(mode==='ordinary'?'generic-records':'reviewed-instantiations')+'-'+host+'.json'
    assert.equal(sha(report),sha(readFileSync(join(history,prior))),prior)
    const result=JSON.parse(report)
    const row=host==='c'?result.reports[0]:result
    assert.ok(result.reproducible&&row.compilerFreePath&&row.sourceRemovedBeforeInstallation&&row.offlineInstall)
    const manifest=get(dir+'binding-manifest.json')
    assert.equal(sha(read(dir+'binding.v3.json')),row.bindingIrSha256)
    assert.equal(manifest.bindingIrSha256,row.bindingIrSha256)
    assert.deepEqual(get(dir+'binding.v3.json'),get(dir+'binding-ir.json'))
    assert.equal(manifest.exports.length,10)
    assert.equal(sha(read(dir+(host==='c'?'package-set':'component-package')+'-receipt.json')),row.receiptSha256)
    if(host==='npm') {
      assert.equal(result.checks,1010)
      assert.equal(result.rejections,1005)
      assert.ok(result.typescript.strict&&!result.typescript.skipLibCheck)
      assert.equal(sha(read(dir+'index.d.ts')),result.typescript.declarationsSha256)
      assert.equal(get(dir+'private-abi.json').version,7)
      assert.ok(read('control/legacy.sha256').includes(result.runtimeArchiveSha256+'  ./packages/'+result.receipt.runtime.archive))
    } else {
      assert.equal(row.checks,1013)
      assert.equal(get(dir+'adapter-layout.json').bindingAbi,1)
      assert.equal(get(dir+'installed-layout.json')['genericrecords_nat_box.size'],32)
      assert.deepEqual(get(dir+'model.json').bindingIr,get(dir+'binding.v3.json'))
      assert.equal(get(dir+'native-c-adapter.json').runtimeIdentity,row.packages[0].runtimeIdentity)
    }
  }
}
const compare=(key,project=x=>x)=>assert.deepEqual(...['ordinary','reviewed'].map(mode=>project(get(key.replace('@',mode)))))
for(const host of ['c','npm']) {
  compare('@/'+host+'/binding.v3.json',signature)
  compare('@/'+host+'/binding-manifest.json',m=>m.exports)
  compare('@/'+host+'/consumer.json',r=>(r.reports?.[0]??r).consumerSha256)
}
compare('ticket/@/binding.v4.json',signature)
for(const layer of ['installed','adapter']) compare('@/c/'+layer+'-layout.json')
compare('@/c/runtime.json')
compare('@/npm/runtime-identity.json')
compare('@/npm/private-abi.json')
for(const f of ['include/detail/genericrecords_gmp.h','include/genericrecords.h','adapter.h']) {
  const strip=mode=>read(mode+'/c/'+f).replace(/\/\*[\s\S]*?\*\//g,'')
    .replace(/GENERICRECORDS_BINDING_IR_SHA256 "[a-f0-9]{64}"/,'DIGEST')
    .split('\n').map(line=>line.startsWith('static inline genericrecords_status ')?
      line.replace(/\b(value|values|count|arg0)\b/g,'arg0'):line).join('\n')
  assert.equal(sha(strip('ordinary')),sha(strip('reviewed')),f)
}
const tests=get('tests.json')
assert.equal(tests.installed.length,11)
assert.equal(tests.dict.length,8)
assert.equal(tests.legacy.length,8)
assert.deepEqual(list(root),list(frozen))
for(const name of list(frozen)) assert.equal(sha(read(name)),sha(readFileSync(join(frozen,name))),name)
console.log('Public signatures, constructors, ABI layouts, copy consumers, archives, loaders and receipts match v1')
