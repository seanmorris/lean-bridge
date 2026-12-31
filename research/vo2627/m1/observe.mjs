// Observe the existing harness at its cleanup boundary. Keep the deletion and
// all compilation, handoff, relocation and consumer checks intact.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { basename, dirname, join, relative } from 'node:path'
import { tmpdir } from 'node:os'
const output = process.env.M1_CAPTURE
if (!output) throw Error('M1_CAPTURE must be a fresh directory')
const remove = fs.promises.rm
const seen = new Set()
fs.promises.rm = async function (path, options) {
  if (typeof path === 'string' && dirname(path) === tmpdir() &&
      /^lean-bridge-(generic-records?|reviewed-instantiation)-/.test(basename(path)) &&
      options?.recursive && !seen.has(path) && fs.existsSync(path)) {
    seen.add(path)
    function visit(dir) {
      for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
        const file = join(dir,e.name)
        if (e.isDirectory() && !['.lake','.git','empty-cache'].includes(e.name)) visit(file)
        if (!e.isFile() || !/\.(json|d\.ts|h|tgz|tar\.gz)$/.test(e.name)) continue
        if (fs.statSync(file).size > (12 << 20)) continue
        const target = join(output,basename(path),relative(path,file))
        fs.mkdirSync(dirname(target),{recursive:true})
        fs.copyFileSync(file,target)
      }
    }
    visit(path)
  }
  return remove.call(this,path,options)
}
syncBuiltinESMExports()
