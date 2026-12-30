/** Compare clean Lean-to-C compilation in alternating order. No adapter or linker in this clock. */
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const lean=join(execFileSync('lean',['--print-prefix'],{encoding:'utf8'}).trim(),'bin/lean')
const chain = 'structure Chain (α : Type) where\n  item : α\n  tail : Option (Chain α)\n'
const fn = (type,i=0) => 'def pass'+i+' (x : '+type+') : '+type+' := x\n'
const mutual = 'mutual\n  structure L (α : Type) where\n    item : α\n    tail : Option (R α)\n  structure R (α : Type) where\n    item : α\n    tail : Option (L α)\nend\n'
const types = ['Nat','String','Bool','UInt8','UInt16','UInt32','UInt64','Int']
const programs = {
  baseline:fn('Nat'),
  direct:'inductive T where\n  | empty\n  | next (xs : Array T)\n'+fn('T'),
  wrapped:'structure Children (α : Type) where\n  items : Array α\ninductive T where\n  | empty\n  | next (xs : Children T)\n'+fn('T'),
  single:chain+fn('Chain Nat'),
  repeated:chain+types.map((_,i)=>fn('Chain Nat',i)).join(''),
  distinct:chain+types.map((t,i)=>fn('Chain '+t,i)).join(''),
  mutual:mutual+types.map((_,i)=>fn((i%2?'L':'R')+' Nat',i)).join('')
}
const rows=Object.entries(programs).map(([name,source])=>({name,source,samplesMs:[]}))
for(let pass=-1;pass<5;pass++) {
  for(const row of pass%2 ? rows.toReversed() : rows) {
    const cwd=mkdtempSync(join(tmpdir(),'compile-'))
    try {
      writeFileSync(join(cwd,'Bench.lean'),row.source)
      const start=performance.now()
      execFileSync(lean,['-j2','-o','Bench.olean','-c','Bench.c','Bench.lean'],{cwd})
      const ms=performance.now()-start
      const c=readFileSync(join(cwd,'Bench.c'))
      const digest=createHash('sha256').update(c).digest('hex')
      if(pass===-1) Object.assign(row,{cBytes:c.length,digest})
      else { assert.equal(row.digest,digest); row.samplesMs.push(ms) }
    } finally { rmSync(cwd,{recursive:true,force:true}) }
  }
}
for(const row of rows) row.medianMs=row.samplesMs.toSorted((a,b)=>a-b)[2]
console.log(JSON.stringify(rows,null,2))
