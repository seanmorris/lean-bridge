// Exercise a copy so failures can never update the historical expectations.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
const verify=join(import.meta.dirname,'verify.mjs')
const fixture=join(import.meta.dirname,'v1')
function run(dir) {
  const r=spawnSync(process.execPath,[verify,dir],{encoding:'utf8',maxBuffer:4<<20})
  if(r.error) throw r.error
  return r
}
test('a pristine independent copy passes',t=>{
  const dir=mkdtempSync(join(tmpdir(),'control-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  cpSync(fixture,dir,{recursive:true})
  const r=run(dir)
  assert.equal(r.status,0,r.stderr.slice(0,500))
})
const cases=[
  ['collapsed aliases','corpus/native-library-v1-ordinary.v3.json',d=>d.types.find(t=>t.name==='B').id='lean:Probe.A'],
  ['lost refusal','corpus/component-scalars-v1-reviewed.v3.json',d=>d.declarations.push({name:'entries'})],
  ['wrong parent','additional/native-library-v1-reviewed.v3.json',d=>d.types.find(t=>t.name==='NatChild').fields[0].type.id='lean:Probe.Other'],
  ['changed layout','reviewed/c/installed-layout.json',d=>d['genericrecords_nat_box.count']++],
  ['stale receipt','ordinary/npm/component-package-receipt.json',d=>d.runtime.sha256='0'.repeat(64)],
  ['changed constructor','corpus/native-library-v1-ordinary.v3.json',d=>d.declarations.find(t=>t.name==='checked').source.extensions['lean-lang.org/refinements'].parameters[0].constructor='Probe.other'],
  ['wrong borrow anchor','ticket/reviewed/binding.v4.json',d=>d.declarations.find(t=>t.name==='bundle').result.lifetime.anchor='owner0'],
  ['missing phantom argument','ordinary/c/binding.v3.json',d=>d.types.find(t=>t.name==='MarkerTag').source.extensions['lean-lang.org/instantiation'].arguments=[]]
]
for(const [name,path,change] of cases) test('rejects '+name,t=>{
  const dir=mkdtempSync(join(tmpdir(),'mutation-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  cpSync(fixture,dir,{recursive:true})
  const target=join(dir,path)
  const original=readFileSync(target,'utf8')
  const data=JSON.parse(original)
  const before=JSON.stringify(data)
  change(data)
  assert.notEqual(JSON.stringify(data),before)
  writeFileSync(target,JSON.stringify(data))
  const r=run(dir)
  assert.equal(r.status,1)
  assert.match(r.stderr,/AssertionError/)
})

import { checkSites } from './sites.mjs'
test('allow only an exact newly supported site on its named profile',()=>{
  const profile='native-library-v1'
  const before={identity:'Probe.example',ordinary:'unsupported',review:'no supported signature'}
  const after={identity:'Probe.example',ordinary:'supported',review:'selected',types:['lean:Probe.Example']}
  const change={profile,identity:before.identity,decision:'#2631',before,after}
  const check=(changes,row=after)=>checkSites(profile,[before],[row],changes)
  assert.throws(()=>check([]),/explicit expectation/)
  assert.throws(()=>check([{...change,profile:'component-scalars-v1'}]),/explicit expectation/)
  assert.throws(()=>check([change,change]),/duplicate/)
  assert.throws(()=>check([change],before),/stale/)
  assert.throws(()=>check([change],{...after,types:[]}))
  check([change])
})
