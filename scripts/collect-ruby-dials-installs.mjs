/** @file Admit actual stock repaired Ruby iterator executions only after joining both real cold-build pairs. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {rubyDialsScope,repairedRubyDialsProducer as p,rubyDialsCases} from "./lib/ruby-dials-keys.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const read=async path=>{const raw=await readFile(path),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;};
const original=await readFile(new URL("../docs/evidence/package-repair-f3376a0/ruby-dials-control.json",import.meta.url));assert.equal(sha256(original),"ff9a783e0244e84ba5673eddd93062b518a086f96c1e40d5eb60364549d64900");const control=JSON.parse(original),records={};let sources,provenance;
for(const route of dialsRoutes)
{
	const r=await read(join(root,route+"-repair/origin.json"));assert.deepEqual([r.product,r.verifier,r.route],[product,p.verifier,route]);if(sources)
	{assert.deepEqual(r.sources,sources);assert.deepEqual(r.provenance,provenance);}else
	{sources=r.sources;provenance=r.provenance;}
	records[route]={group: r.group,trials: r.trials,data: r.data,opened: r.opened,stock: await read(join(root,"stock-"+route+"-repair.json"))};
}
const result={schemaVersion: 1,scope: rubyDialsScope,product,verifier: p.verifier,sources,provenance,records};const cases=rubyDialsCases(control,result,new Set());assert.equal(cases.length,2);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock repaired Ruby Dials signatures "+sha256(raw));
