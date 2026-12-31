// Exclude wall time but require each named test to have actually run.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
const [root,dir]=process.argv.slice(2).map(s=>resolve(s))
const pass={}
for(const [name,count] of [['dict',8],['installed',11]]) {
  const text=readFileSync(join(root,name+'.tap'),'utf8')
  assert.match(text,new RegExp('^# pass '+count+'$','m'))
  for(const kind of ['fail','skipped','cancelled','todo']) assert.ok(text.includes('# '+kind+' 0\n'))
  pass[name]=text.match(/^ok \d+ - .+$/gm).sort()
  assert.equal(pass[name].length,count)
}
pass.legacy=readFileSync(join(root,'old.log'),'utf8').split('\n').filter(l=>/^(Checking |Installed .* checks passed$)/.test(l))
assert.deepEqual(pass.legacy,['ordinary','reviewed'].flatMap(mode=>['Checking '+mode,
  'Installed scoped Ticket checks passed','Installed YAML View checks passed','Installed YAML worker checks passed']))
const copy=join(dir,'compare.ts')
copyFileSync(new URL('compare.ts',import.meta.url),copy)
try {
  const options=['--strict','--noEmit','--skipLibCheck','false','--target','es2022','--module','nodenext','--typeRoots',join(root,'no-ambient-types')]
  execFileSync(resolve('node_modules/.bin/tsc'),[...options,copy],{stdio:'inherit'})
  pass.strictCompatibility=options.slice(0,-2)
} finally {rmSync(copy)}
writeFileSync(join(dir,'tests.json'),JSON.stringify(pass,null,2)+'\n',{flag:'wx'})
console.log('Installed and companion controls, legacy consumers and strict TypeScript passed')
