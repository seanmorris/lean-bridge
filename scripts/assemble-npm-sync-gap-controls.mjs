/** @file Keep fresh named Node and browser rehearsals distinct from any repaired-release qualification. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareNamedGap,syncGapParents} from "./lib/repaired-npm-gap-deliveries.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length);const suites={};
for(const [module,parent] of Object.entries(syncGapParents))
{
	const previous=await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-"+module.toLowerCase()+".json",import.meta.url));
	const group=suites[module]={parent};
	for(const browser of [false,true])
	{
		const bytes=await readFile(join(dir,module+(browser?"-browser":"")+"-control.json"),"utf8"),r=JSON.parse(bytes);assert.equal(bytes,canonicalJson(r));
		assert.deepEqual([r.scope,r.module,r.candidate],["historical-named-sync-gap-control",module,JSON.parse(previous).local.candidate]);
		compareNamedGap(module,r,previous,true,browser);group[browser?"browser":"node"]=r.rows;
	}
}
const bytes=canonicalJson({scope: "historical-named-sync-gap-controls",suites});await writeFile(out,bytes,{flag: "wx"});console.log(sha256(bytes));
