// Compare two independent builds before recording a single copy of each file.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { measure } from './layout.mjs'
const root=resolve(process.argv[2])
const out=resolve(process.argv[3])
const history=fileURLToPath(new URL('../../vo2662/evidence/',import.meta.url))
const capture=join(root,'captured')
const roots=readdirSync(capture).map(p=>join(capture,p))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const read=p=>readFileSync(p,'utf8')
const digest=p=>sha(readFileSync(p))
const {canonicalizeBindingIr,hashBindingIr}=await import(resolve('src/binding-ir/canonical.mjs'))
const {validateBindingIr}=await import(resolve('src/binding-ir/contract.mjs'))
const {canonicalJson}=await import(resolve('src/capsule/node.mjs'))
const packageRoot='release/packages/c/genericrecords-1.0.0-c/'
const nativeFiles={
  'binding-ir.json':'native/component/binding-ir.json',
  'model.json':'native/component/model.json',
  'adapter.h':'native/c-binding/include/genericrecords.h',
  'binding-manifest.json':'native/c-binding/binding-manifest.json',
  'native-c-adapter.json':'native/c-binding/native-c-adapter.json',
  'runtime.json':'native/runtime/runtime.json',
  'package-set-receipt.json':'package-set-receipt.json',
  'native-component.json':'native/component/native-component.json'
}
const npmFiles={
  'binding-ir.json':'component/package/metadata/binding-ir.json',
  'binding-manifest.json':'component/package/binding-manifest.json',
  'index.d.ts':'component/package/index.d.ts',
  'package.json':'component/package/package.json',
  'runtime-package.json':'runtime/package/package.json',
  'runtime-identity.json':'runtime/package/runtime-identity.json',
  'runtime-requirement.json':'component/package/metadata/runtime-requirement.json',
  'bundle.json':'component/package/metadata/component-release-bundle.json',
  'component-package-receipt.json':'component-package-receipt.json',
  'package-set-receipt.json':'package-set-receipt.json'
}
export function capturePackage(mode,host,output) {
  const reviewed=mode==='reviewed'
  const group=reviewed?'reviewed-instantiations':'generic-records'
  const report=group+'-'+host+'.json'
  const reportBytes=read(join(capture,report))
  assert.equal(sha(reportBytes),digest(join(history,report)),report+' versus #2662')
  const observed=JSON.parse(reportBytes)
  const row=host==='c'?observed.reports[0]:observed
  assert.equal(observed.reproducible,true)
  for (const key of ['sourceRemovedBeforeInstallation','offlineInstall','compilerFreePath']) assert.equal(row[key],true,key)
  const authors=roots.filter(dir=>existsSync(join(dir,host==='c'?'release/native/component/model.json':'npm-0/component-package-receipt.json')) &&
    existsSync(join(dir,'project/api.binding-ir.json'))===reviewed)
  assert.equal(authors.length,host==='c'?2:1,mode+' '+host)
  const snapshots=[]
  for(const i of [0,1]) {
    const dir=authors[host==='c'?i:0]
    const files={'exports.json':'project/lean-bridge.exports.json'}
    if(reviewed) files['approval.json']='project/api.binding-ir.json'
    const data={}
    if(host==='c') {
      for(const [name,path] of Object.entries(nativeFiles)) files[name]='release/'+path
      for(const p of ['include/genericrecords.h','include/detail/genericrecords_gmp.h','lean-bridge-package.json','package-metadata.json'])
        files[p]=packageRoot+p
      for(const name of ['runtime.json','component/model.json','component/binding-ir.json','native-c-adapter.json']) {
        const key=name.split('/').at(-1)
        assert.equal(digest(join(dir,packageRoot+'share/lean-bridge',name)),digest(join(dir,files[key])),name)
      }
      for(const [layer,key] of [['adapter','adapter.h'],['installed','include/genericrecords.h']])
        data[layer+'-layout.json']=canonicalJson(measure(join(dir,files[key])))
      assert.equal(sha(canonicalJson(JSON.parse(read(join(dir,files['model.json']))))),row.modelSha256)
    } else {
      const npm='npm-'+i+'/'
      for(const [name,path] of Object.entries(npmFiles)) files[name]=npm+path
      files['private-abi.json']='build-'+i+'/bundle/binding/private-abi.json'
      assert.equal(digest(join(dir,files['binding-ir.json'])),row.bindingIrFileSha256)
      assert.equal(digest(join(dir,files['index.d.ts'])),row.typescript.declarationsSha256)
      for(const artifact of [row.receipt.package,row.receipt.runtime])
        assert.equal(digest(join(dir,npm,artifact.archive)),artifact.sha256)
    }
    for(const [name,path] of Object.entries(files)) data[name]=read(join(dir,path))
    const receiptKey=host==='c'?'package-set-receipt.json':'component-package-receipt.json'
    assert.equal(sha(data[receiptKey]),row.receiptSha256)
    const ir=validateBindingIr(JSON.parse(data['binding-ir.json']))
    assert.equal(hashBindingIr(ir),row.bindingIrSha256)
    assert.equal(JSON.parse(data['binding-manifest.json']).bindingIrSha256,row.bindingIrSha256)
    if(reviewed) assert.equal(hashBindingIr(JSON.parse(data['approval.json'])),row.reviewedBindingIrSha256)
    data['binding.v3.json']=canonicalizeBindingIr(ir)
    snapshots.push(data)
  }
  for(const [key,bytes] of Object.entries(snapshots[0])) {
    assert.equal(sha(bytes),sha(snapshots[1][key]),mode+'/'+host+'/'+key)
    mkdirSync(join(output,key,'..'),{recursive:true})
    writeFileSync(join(output,key),bytes,{flag:'wx'})
  }
  writeFileSync(join(output,'consumer.json'),reportBytes,{flag:'wx'})
  console.log(mode,host,'both roots agree on',Object.keys(snapshots[0]).length,'files and match #2662')
}
for(const pair of process.argv.slice(4)) capturePackage(...pair.split('/'),join(out,pair))
