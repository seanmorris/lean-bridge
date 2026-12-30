// Produce evidence in an empty scratch location. No updates to the frozen data.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, mkdirSync, writeFileSync, cpSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root=resolve(process.argv[2])
const out=resolve(process.argv[3])
const history=fileURLToPath(new URL('../../vo2662/evidence/',import.meta.url))
const read=p=>readFileSync(p,'utf8')
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const lab=join(root,'corpus')
mkdirSync(out)
cpSync(join(root,'pins'),join(out,'control'),{recursive:true})
const index={}
const hashKey='lean-lang.org/elaboration-sha256'
function publicIr(doc) {
  const result=structuredClone(doc)
  assert.match(result.producers[0].extensions[hashKey],/^[a-f0-9]{64}$/)
  delete result.producers[0].extensions[hashKey]
  return result
}
for(const variant of ['a','b','candidate','reverse','import','extra']) {
  const dir=join(lab,variant)
  const list=readdirSync(dir).filter(p=>p.endsWith('.json') && p!=='compiler-ms.json').sort()
  assert.equal(list.length,20)
  const files=Object.fromEntries(list.map(p=>[p,sha(join(dir,p))]))
  index[variant]=files
  if(variant==='b'||variant==='candidate') {
    assert.deepEqual(files,index.a)
    continue
  }
  for(const profile of ['native-library-v1','component-scalars-v1']) {
    const name=part=>profile+'-'+part+'.json'
    const get=(part,v=variant)=>JSON.parse(read(join(lab,v,name(part))))
    const copy=(part,folder)=>cpSync(join(dir,name(part)),join(out,folder,name(part)))
    if(variant==='a') {
      for(const f of ['ir','ordinary','results','replay']) assert.equal(files[name(f)],sha(join(history,name(f))),name(f))
    }
    for(const f of ['ordinary','replay']) {
      const current=get(f)
      assert.deepEqual(current.request.exports,get(f+'-order'))
      if(variant==='extra'){copy(f,'additional'); continue}
      if(variant==='a') continue
      const expected=get(f,'a')
      assert.notEqual(current.reportSha256,expected.reportSha256)
      const meta=current.request.metadata
      assert.notEqual(meta.invocationIdentitySha256,expected.request.metadata.invocationIdentitySha256)
      // Alter only the enumerated input identities and their dependent digests.
      expected.reportSha256=current.reportSha256
      expected.request.metadata.invocationIdentitySha256=meta.invocationIdentitySha256
      if(variant==='reverse') expected.request.exports.reverse()
      if(variant==='import') {
        assert.deepEqual(meta.modules.map(m=>m.name),['Portable','Unrelated','Corpus'])
        assert.deepEqual(meta.modules[0],expected.request.metadata.modules[0])
        assert.notEqual(meta.modules[2].sourceSha256,expected.request.metadata.modules[1].sourceSha256)
        expected.request.modules.splice(1,0,'Unrelated')
        expected.request.metadata.modules=meta.modules
      }
      assert.deepEqual(current,expected)
      writeFileSync(join(out,variant+'-'+profile+'-'+f+'.json'),
        JSON.stringify({request:current.request,reportSha256:current.reportSha256},null,2)+'\n')
    }
    for(const f of ['ordinary.v3','approved.v3','reviewed.v3','source.v3']) {
      if(variant==='extra'||variant==='a') copy(f,variant==='a'?'corpus':'additional')
      else if(f==='source.v3') assert.equal(files[name(f)],index.a[name(f)])
      else assert.deepEqual(publicIr(get(f)),publicIr(get(f,'a')))
    }
    assert.deepEqual(publicIr(get('approved.v3')),publicIr(get('reviewed.v3')))
    assert.deepEqual(get('ir'),get('ordinary.v3'))
    if(variant==='extra') copy('results','additional')
    else assert.equal(files[name('results')],index.a[name('results')])
  }
}
writeFileSync(join(out,'corpus-digests.json'),JSON.stringify(index,null,2)+'\n')
console.log('Corpus bytes, export orders, unrelated module, reviewer and candidate checked')
