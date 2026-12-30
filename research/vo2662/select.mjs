/** Installed consumer. Compare equal results at different selection densities. */
import assert from 'node:assert/strict'
import {parse} from '@lean-bridge/yaml'
import api from '@lean-bridge/yaml-views'
import {yamlViews} from './demos/lean-yaml/views/api.mjs'
const views=yamlViews(api)
const size=128
const input='items: ['+Array.from({length:size},(_,i)=>i).join(', ')+']\n'
// Count the materialized public data only. Excludes Views, caches and runtime state.
function objects(value, seen=new Set()) {
  if(value===null||typeof value!=='object'||seen.has(value)) return 0
  seen.add(value)
  return 1+Object.values(value).reduce((n,x)=>n+objects(x,seen),0)
}
const sample=parse(input)
const expected=sample.ok[0].pairs[0][1].items
const fresh=views.parse(input)
const held=fresh.unwrap().at(0).get('items')
const array=held.snapshot()
assert.deepEqual(array.items,expected)
const materialized={copy:objects(sample),array:objects(array),leaf:objects(held.at(size-1).snapshot())}
assert.equal(fresh.dispose(),true)
const workloads=[]
for(const count of [1,8,32,128]) {
  const indices=Array.from({length:count},(_,i)=>size-1-Math.floor(i*size/count))
  const sum=read=>indices.reduce((n,i)=>n+read(i).n,0n)
  const check=sum(i=>expected[i])
  const operations={
    copy:()=>{
      const items=parse(input).ok[0].pairs[0][1].items
      return sum(i=>items[i])
    },
    leaves:()=>{
      const root=views.parse(input)
      try {
        const items=root.unwrap().at(0).get('items')
        return sum(i=>items.at(i).snapshot())
      } finally {root.dispose()}
    },
    array:()=>{
      const root=views.parse(input)
      try {
        const items=root.unwrap().at(0).get('items').snapshot().items
        return sum(i=>items[i])
      } finally {root.dispose()}
    }
  }
  for(const [mode,fn] of Object.entries(operations))
    workloads.push({count,mode,fn,check,samplesMs:[]})
}
const rounds=21,warmups=6
for(let i=-warmups;i<rounds;i++) {
  // Rotate the starting operation and reverse every other round.
  const k=(i+warmups)%workloads.length
  const rotated=workloads.slice(k).concat(workloads.slice(0,k))
  for(const w of i%2?rotated.reverse():rotated) {
    const start=performance.now()
    const result=w.fn()
    const elapsed=performance.now()-start
    assert.equal(result,w.check)
    if(i>=0) w.samplesMs.push(elapsed)
  }
}
assert.equal(api.close(),true)
const results=workloads.map(({count,mode,check,samplesMs})=>({
  count,mode,sum:String(check),samplesMs,medianMs:samplesMs.toSorted((a,b)=>a-b)[Math.floor(rounds/2)]
}))
console.log(JSON.stringify({size,warmups,rounds,materialized,results}))
