/** @file Assemble direct-call receipts only after they agree with every original successor corpus. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareDirectRepair,directCallParents,directCallSites,repairedDirectParents,repairedDirectFile} from "./lib/successor-direct-call-sites.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [dir,out,...extra]=args;assert.ok(out&&!extra.length,"Expected [--repair] RECEIPT_DIRECTORY NEW_BUNDLE");
const cases={},all=new Set(),comparisons={},prior=repair?await readFile(new URL("../docs/evidence/successor-c601940/direct-callable-sites.json",import.meta.url)):null;
for(const key of Object.keys(repair?repairedDirectParents:directCallParents))
{
	const raw=await readFile(join(dir,key+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));
	const parent=JSON.parse(await readFile(new URL("../docs/evidence/"+(repair?"package-repair-f3376a0/"+repairedDirectFile(key):"successor-c601940/"+key+"-hosted.json"),import.meta.url)));
	const positions=directCallSites(key,parent,r,repair);assert.deepEqual(positions,r.positions);
	if(repair)comparisons[key]=compareDirectRepair(prior,key,parent,r);
	for(const id of positions)
	{assert.ok(!all.has(id));all.add(id);}
	cases[key]=r;
}
if(repair)assert.equal(all.size,44);
const result=canonicalJson({scope: repair?"installed-repaired-direct-callable-sites":"installed-successor-direct-callable-sites",positions: [...all].sort(),cases,...repair?{comparisons}:{}});
await writeFile(out,result,{flag: "wx"});console.log(all.size+" verified callable positions: "+sha256(result));
