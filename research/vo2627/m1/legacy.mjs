// Read only the selected public artifacts from the earlier, receipted packages.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { signature } from './signature.mjs'
const { canonicalizeJsonValue }=await import(resolve('src/binding-ir/canonical.mjs'))
const { validateOwnedAggregateBindingIr }=await import(resolve('src/binding-ir/contract.mjs'))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const dir=resolve(process.argv[2])
const legacy=process.env.LEGACY
const contracts=[]
for(const mode of ['ordinary','reviewed']) {
  const out=join(dir,'ticket',mode)
  mkdirSync(out,{recursive:true})
  const archive=join(legacy,'packages',mode,'@owned-borrows-1.2.3.tgz')
  const receipt=JSON.parse(readFileSync(join(dir,'control','default-'+mode+'-receipt.json')))
  const expected=receipt.packages.find(p=>p.name==='@owned/borrows').artifacts[0].sha256
  assert.equal(sha(readFileSync(archive)),expected)
  const get=name=>execFileSync('tar',['xOzf',archive,'package/'+name])
  const ir=validateOwnedAggregateBindingIr(JSON.parse(get('metadata/compiler/binding-ir.json')))
  const bytes=canonicalizeJsonValue(ir)
  const manifest=get('binding-manifest.json')
  assert.equal(sha(bytes),JSON.parse(manifest).bindingIrSha256)
  const abi=get('metadata/compiler/private-abi.json')
  assert.equal(JSON.parse(abi).version,12)
  assert.equal(JSON.parse(abi).layout.native.model.bindingIrSha256,sha(bytes))
  assert.deepEqual(JSON.parse(abi).layout.native.model.bindingIr,ir)
  contracts.push(signature(ir))
  for(const [name,data] of Object.entries({'binding.v4.json':bytes,'private-abi.json':abi,
    'binding-manifest.json':manifest,'index.d.ts':get('index.d.ts'),'checked.d.ts':get('checked.d.ts')}))
    writeFileSync(join(out,name),data,{flag:'wx'})
}
assert.deepEqual(contracts[0],contracts[1])
console.log('Legacy v4 manifest, private ABI and positional borrow anchors verified on both routes')
