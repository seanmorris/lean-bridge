/** @file Assemble direct-call receipts only after they agree with every original successor corpus. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {directCallParents,directCallSites} from "./lib/successor-direct-call-sites.mjs";

const [dir,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected RECEIPT_DIRECTORY NEW_BUNDLE");
const cases={},all=new Set();
for(const key of Object.keys(directCallParents))
{
	const raw=await readFile(join(dir,key+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));
	const parent=JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/"+key+"-hosted.json",import.meta.url)));
	const positions=directCallSites(key,parent,r);assert.deepEqual(positions,r.positions);
	for(const id of positions)
	{assert.ok(!all.has(id));all.add(id);}
	cases[key]=r;
}
const result=canonicalJson({scope: "installed-successor-direct-callable-sites",positions: [...all].sort(),cases});
await writeFile(out,result,{flag: "wx"});console.log(all.size+" verified callable positions: "+sha256(result));
