// Compile the exported header. The parser identifies fields, the C compiler
// supplies all sizes, alignments and offsets.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
export function measure(header) {
  const gmp = readFileSync(header,'utf8').includes('detail/genericrecords_gmp.h')
  const source = readFileSync(gmp ? join(dirname(header),'detail/genericrecords_gmp.h') : header,'utf8')
  const queries = []
  function field(key,expr) {
    queries.push('printf("'+key+' %zu\\n", (size_t)('+expr+'));')
  }
  if (!gmp) field('bindingAbi','GENERICRECORDS_BINDING_ABI_VERSION')
  for(const type of [...(gmp?['genericrecords_nat']:[]),'genericrecords_status','genericrecords_error_code','genericrecords_boxes_t']) {
    field(type+'.size','sizeof('+type+')')
    field(type+'.alignment','_Alignof('+type+')')
  }
  const structs = gmp ? [...source.matchAll(/struct (genericrecords_gmp_\w+) \{([^}]+)\};/g),
    ['','genericrecords_gmp_error',source.match(/typedef struct \{([^}]+)\} genericrecords_gmp_error;/)[1]]]
    : [...source.matchAll(/typedef struct (genericrecords_\w+) \{([^}]+)\} \1;/g)]
  assert.equal(structs.length,gmp ? 13 : 15)
  for(const [,key,body] of structs) {
    const type = key.replace('genericrecords_gmp_','genericrecords_')
    field(type+'.size','sizeof('+type+')')
    field(type+'.alignment','_Alignof('+type+')')
    for(const line of body.split(';').map(f=>f.trim()).filter(Boolean)) {
      const name=line.match(/\(\*(\w+)\)/)?.[1] ?? line.match(/(\w+)$/)?.[1]
      assert.ok(name,line)
      field(type+'.'+name,'offsetof('+type+','+name+')')
    }
  }
  const tmp=mkdtempSync(join(tmpdir(),'layout-'))
  try {
    const exe=join(tmp,'measure')
    const input='#include <stdio.h>\n#include "genericrecords.h"\nint main(void) {\n'+queries.join('\n')+'\nreturn 0; }\n'
    execFileSync('cc',['-std=c11','-Wall','-Werror','-I',dirname(header),'-x','c','-','-o',exe],{input})
    return Object.fromEntries(execFileSync(exe,{encoding:'utf8'}).trim().split('\n').map(row=>{
      const [name,n]=row.split(' ')
      return [name,Number(n)]
    }))
  } finally {rmSync(tmp,{recursive:true,force:true})}
}
