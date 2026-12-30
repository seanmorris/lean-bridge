/** Reinstall the two existing development packages offline, with exactly their shared runtime. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
const packages = resolve(process.argv[2])
const directory = mkdtempSync(join(tmpdir(),'views-'))
const manifest = JSON.parse(readFileSync(new URL('views-input.json',import.meta.url)))
const archives = manifest.map(({name,sha256})=>{
  assert.equal(basename(name),name)
  const archive=join(packages,name)
  assert.equal(createHash('sha256').update(readFileSync(archive)).digest('hex'),sha256)
  return archive
})
const run = (cmd,...args) => execFileSync(cmd,args,{cwd:directory,encoding:'utf8'})
try {
  writeFileSync(join(directory,'package.json'),'{"private":true,"type":"module"}')
  for (const sub of ['shared','lean-yaml/views']) cpSync('demos/'+sub,join(directory,'demos',sub),{recursive:true})
  run('npm','install','--offline','--ignore-scripts','--no-audit','--no-fund',...archives)
  const base='demos/lean-yaml/views/'
  run(process.execPath,resolve('node_modules/typescript/lib/tsc.js'),'--strict','--module','nodenext','--target','es2022',base+'consumer.mts')
  run(process.execPath,base+'consumer.mjs')
  const lifecycle=run(process.execPath,base+'installed.mjs')
  const benchmark=JSON.parse(run(process.execPath,'--expose-gc',base+'benchmark.mjs'))
  cpSync(new URL('select.mjs',import.meta.url),join(directory,'select.mjs'))
  const selection=JSON.parse(run(process.execPath,'select.mjs'))
  console.log(JSON.stringify({manifest,lifecycle,strictTypescript:true,benchmark,selection},null,2))
} finally { rmSync(directory,{recursive:true,force:true}) }
