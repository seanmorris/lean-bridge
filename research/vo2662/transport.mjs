/** Isolated ABI 8 shapes. Only the scratch copy of the JS codec gets a larger depth cap. */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
const { generateComponentRecursiveAdapters } = await import(resolve('src/build/component-recursive-adapters.mjs'))
const { componentRecursiveTypes } = await import(resolve('src/build/component-recursive-lean.mjs'))
const { sha256 } = await import(resolve('src/capsule/node.mjs'))
const named = name => ({kind:'named',id:'lean:Probe.'+name})
const field = (name,type) => ({name,type})
const apply = (constructor,...args) => ({kind:'apply',constructor,arguments:args})
const root = named('Root'), wrapper = named('Wrapper'), other = named('Other')
const array = apply('array',root)
const modeNames = ['direct','preserved','transparent','pairs','wrappedPairs','mutual','spine']
function graph(mode) {
  const types = []
  const branch = (ref,child) => types.push({kind:'variant',id:ref.id,cases:[
    {name:'empty',fields:[]}, {name:'next',fields:[field('xs',child)]}
  ]})
  const pairs = apply('array',apply('tuple',{kind:'primitive',name:'string'},root))
  if (mode === 'mutual') {
    branch(root,apply('array',other))
    branch(other,array)
  } else if (mode === 'preserved' || mode === 'wrappedPairs') {
    branch(root,wrapper)
    types.push({kind:'record',id:wrapper.id,fields:[field('items',mode === 'preserved' ? array : pairs)]})
  } else if (mode === 'transparent') {
    branch(root,wrapper)
    types.push({kind:'alias',id:wrapper.id,target:array})
  } else branch(root,mode === 'spine' ? root : mode === 'pairs' ? pairs : array)
  return {schemaVersion:1,root,types}
}
function value(mode,depth,fanout=1) {
  let x = {kind:'empty'}
  for (let level=0;level<depth;level++) {
    const elements = Array.from({length:fanout},(_,i)=>
      mode==='pairs'||mode==='wrappedPairs' ? [String(i),x] : x)
    const xs = mode==='spine' ? x : mode==='preserved'||mode==='wrappedPairs' ? {items:elements} : elements
    x = {kind:'next',xs}
  }
  return x
}
const sizes = []
for (const mode of modeNames) {
  for (const copies of [1,8]) {
    const abi = {version:8,dispatch:'copied-graph-frame-v1',types:graph(mode).types,
      exports:Array.from({length:copies},(_,i)=>({bindingId:'probe'+i,
        symbol:'lean_bridge_'+sha256('probe'+i).slice(0,24),parameters:[root],result:root,resultMode:'value'}))}
    const generate = () => generateComponentRecursiveAdapters(abi)
    const source = generate()
    const generationMs = Array.from({length:9},()=>{
      const t = performance.now()
      const generated = generate()
      const elapsed = performance.now()-t
      assert.equal(generated,source)
      return elapsed
    })
    sizes.push({mode,copies,helperTypes:componentRecursiveTypes(abi).length,
      cBytes:Buffer.byteLength(source),sha256:sha256(source),generationMs})
  }
}
const scratch = mkdtempSync(join(tmpdir(),'depth-study-'))
const measurements = [], negatives = []
const median = values => values.toSorted((a,b)=>a-b)[Math.floor(values.length/2)]
try {
  for (const cap of [128,1024]) {
    const dir = cap===128 ? resolve('src') : scratch
    if (cap===1024) {
      for (const name of ['abi','release','binding-ir']) cpSync('src/'+name,join(dir,name),{recursive:true})
      const path = join(dir,'abi/component-recursive.mjs')
      const original = readFileSync(path,'utf8')
      assert.equal(original.split('valueDepth: 128').length,2)
      writeFileSync(path,original.replace('valueDepth: 128','valueDepth: 1024'))
    }
    const { compileComponentRecursiveCodec:compile } = await import(join(dir,'release/component-recursive-codec.mjs'))
    const { createComponentRecursiveBudget:budget,componentRecursiveLimits:limits } = await import(join(dir,'abi/component-recursive.mjs'))
    assert.equal(limits.valueDepth,cap)
    assert.equal(limits.valueNodes,262144)
    const memory = {HEAP8:new Int8Array(17*1024*1024)}
    function reject(label,fn,pattern) {
      assert.throws(fn,error=>{
        negatives.push({cap,label,error:String(error)})
        return pattern.test(String(error))
      })
    }
    reject('alias cycle',()=>compile({schemaVersion:1,root,types:[{kind:'alias',id:root.id,target:array}]}),/alias cycle|cyclic alias/i)
    reject('dangling',()=>compile({...graph('direct'),root:other}),/unknown nominal identity/)
    const cycle = value('direct',1)
    cycle.xs[0]=cycle
    reject('host cycle',()=>compile(graph('direct')).write(memory,8,cycle,()=>48),/Cyclic copied value/)
    reject('node limit',()=>budget().reserve(262145),/node budget/)
    reject('byte limit',()=>budget().charge(16777217),/budget/)
    const workloads = []
    for (const mode of modeNames) {
      const codec = compile(graph(mode))
      function round(input) {
        let cursor=8, allocations=0
        function allocate(bytes) {
          const pointer = cursor
          cursor += Math.ceil(bytes/8)*8
          allocations++
          return pointer
        }
        const b = budget()
        const slot = allocate(16)
        codec.write(memory,slot,input,allocate,b)
        const {nodes,used:bytes} = b
        const result = codec.read(memory,slot,b)
        assert.equal(b.used,2*bytes)
        assert.equal(b.nodes,2*nodes)
        return {result,nodes,bytes,allocations}
      }
      let lo=0, hi=cap+1
      while (lo+1<hi) {
        const middle = (lo+hi)>>1
        try { round(value(mode,middle)); lo=middle }
        catch(error) { assert.match(error.message,/depth exceeded/); hi=middle }
      }
      round(value(mode,lo))
      reject(mode+' depth '+hi,()=>round(value(mode,hi)),/depth exceeded/)
      assert.equal(round(value(mode,0)).nodes,1)
      for (const [depth,fanout] of [[24,1],[7,2]]) {
        const input = value(mode,depth,fanout)
        const {result,nodes,bytes,allocations} = round(input)
        assert.deepEqual(result,input)
        if (fanout===2 && mode!=='spine' && mode!=='pairs' && mode!=='wrappedPairs') {
          const children = result.xs.items ?? result.xs
          assert.notEqual(children[0],children[1])
        }
        const row = {cap,mode,maxNesting:lo,depth,fanout,nodes,bytes,allocations,samplesUs:[]}
        measurements.push(row)
        workloads.push({row,run:()=>round(input)})
      }
    }
    for (let i=-6;i<15;i++) {
      for (const {row,run} of (i%2 ? workloads.toReversed() : workloads)) {
        const start = performance.now()
        for (let trial=0;trial<8;trial++) run()
        if (i>=0) row.samplesUs.push((performance.now()-start)*1000/8)
      }
    }
    for (const {row} of workloads) row.medianUs=median(row.samplesUs)
  }
} finally { rmSync(scratch,{recursive:true,force:true}) }
console.log(JSON.stringify({node:process.version,sizes,measurements,negatives},null,2))
