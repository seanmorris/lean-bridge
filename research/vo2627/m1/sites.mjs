import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const read=p=>JSON.parse(readFileSync(p))
export function checkSites(profile,original,observed,changes) {
  const left=new Map(original.map(r=>[r.identity,r]))
  const right=new Map(observed.map(r=>[r.identity,r]))
  assert.equal(right.size,observed.length,'duplicate site')
  assert.deepEqual([...right.keys()].sort(),[...left.keys()].sort(),'missing or extra corpus declaration')
  const edits=changes.filter(c=>c.profile===profile)
  const used=new Set()
  for(const [name,before] of left) {
    const after=right.get(name)
    if(isDeepStrictEqual(before,after)) continue
    const approved=edits.find(c=>c.identity===name)
    assert.ok(approved,profile+' '+name+' changed without an explicit expectation')
    assert.match(approved.decision,/^#[1-9][0-9]*$/)
    assert.deepEqual(approved.before,before)
    assert.deepEqual(approved.after,after)
    used.add(name)
  }
  assert.equal(used.size,edits.length,'duplicate or stale site changes')
}
if(process.argv[1] && realpathSync(process.argv[1])===fileURLToPath(import.meta.url)) {
  const profiles=['native-library-v1','component-scalars-v1']
  const original=fileURLToPath(new URL('../../vo2662/evidence/',import.meta.url))
  const changes=read(process.argv[3]??new URL('changes.v1.json',import.meta.url))
  assert.ok(changes.every(c=>profiles.includes(c.profile)))
  for(const p of profiles) {
    const file=p+'-results.json'
    checkSites(p,read(join(original,file)),read(join(process.argv[2]??original,file)),changes)
  }
  console.log('All 46 corpus outcomes accounted for')
}
