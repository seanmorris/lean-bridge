/** Counterfactual naming policies, never an admission oracle. Input is Facts.lean's closed corpus. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const {cIdentifier} = await import(resolve('src/backends/c/generate.mjs'))
const {roots,nodes} = JSON.parse(readFileSync(process.argv[2]))
const id = key => JSON.stringify(key)
const byId = new Map(nodes.map(node=>[id(node.key),node]))
assert.equal(byId.size,nodes.length)
const policies = ['explicit','automatic','generated','separate']
const short = key => key.head.split('.').at(-1)+key.args.map(short).join('')
const generated = key => short(key)+'_'+createHash('sha256').update('probe-v1\0'+id(key)).digest('hex').slice(0,12)
const local = name=>name.split('.').at(-1)
const choose = (site,policy,extraAlias=false,override=null)=>{
  // These vetoes apply before any naming strategy can claim success.
  if (site.site==='Probe.unchecked') return {error:'missing checked constructor'}
  if (site.site==='Probe.nestedChecked') return {error:'nested checked site'}
  const pending = [{key:site.key,explicit:site.alias}], seen = new Set(), bindings = new Map()
  while (pending.length) {
    const {key,explicit} = pending.pop()
    const node = byId.get(id(key))
    assert.ok(node)
    if (key.unsupported) return {error:'unsupported '+key.unsupported}
    if (seen.has(id(key))) continue // a reference to the same closed application
    seen.add(id(key))
    if (!node.builtin) {
      let name = explicit || key.head
      if (key.args.length && !explicit) {
        if (policy==='explicit') return {error:'no alias at '+short(key)}
        if (policy==='automatic') {
          const candidates = [...node.aliases]
          if (extraAlias && key.head==='Probe.Chain') candidates.push('Extra.Imported')
          if (candidates.length!==1) return {error:candidates.length?'ambiguous':'no match'}
          name = candidates[0]
        }
        if (policy==='generated'||policy==='separate') name = override || generated(key)
      }
      const identity = policy==='separate' ? id(key) : name
      bindings.set(id(key),{name,identity})
    }
    // A proof is erased. Its checked site remains a separate obligation.
    for (const field of node.fields) if(field.edge) pending.push({key:field.edge})
    for (const keyArg of key.args) pending.push({key:keyArg})
  }
  return {bindings:[...bindings.values()],visited:seen.size}
}
const rows = roots.map(r=>({site:r.site,choices:Object.fromEntries(policies.map(p=>[p,choose(r,p)]))}))
const get = name=>roots.find(r=>r.site==='Probe.'+name)
const select = (name,...args)=>choose(get(name),...args)
const root = (name,...args)=>select(name,...args).bindings[0]
const tests = []
function control(label,result) { assert.ok(result,label); tests.push(label) }
control('identical closed application, distinct existing aliases',
  root('first','separate').identity===root('second','separate').identity &&
  root('first','separate').name!==root('second','separate').name)
control('different specialization',root('natChain','separate').identity!==root('textChain','separate').identity)
control('changing import breaks unique discovery',!select('directChain','automatic').error &&
  select('directChain','automatic',true).error==='ambiguous')
control('generated default unaffected by import',
  root('directChain','separate').name===root('directChain','separate',true).name)
control('name override preserves key only when separate',
  ['generated','separate'].every(p=>(root('bare',p).identity===root('bare',p,false,'CustomBox').identity)===(p==='separate')))
control('finite mutual specializations',select('left','separate').bindings.length===2 &&
  select('right','separate').bindings.length===2)
const normal = names=>names.map(n=>cIdentifier(local(n)))
const collision = normal(['Alpha.TreeNode','Beta.tree_node'])
control('C collision after normalization',collision[0]===collision[1])
const checkUnique = names=>{
  const normalized = normal(names)
  if(new Set(normalized).size!==names.length) throw Error('duplicate C name')
}
assert.throws(()=>checkUnique(['Alpha.TreeNode','Beta.tree_node']),/duplicate/)
checkUnique(['Alpha.TreeNode','Beta.SecondTree'])
control('hidden refinement and indexed family remain refused',policies.every(p=>
  ['hidden','indexed','unchecked','nestedChecked'].every(name=>select(name,p).error)))
for (const r of roots.toReversed()) {
  const original=rows.find(item=>item.site===r.site)
  for(const policy of policies) assert.deepEqual(choose(r,policy),original.choices[policy])
}
console.log(JSON.stringify({tests,rows},null,2))
