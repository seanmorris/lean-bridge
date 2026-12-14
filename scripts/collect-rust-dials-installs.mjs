/** @file Admit actual stock repaired Rust iterator executions only after joining both real cold-build pairs. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {rustDialsScope,repairedRustDialsProducer as p,rustDialsCases} from "./lib/rust-dials-keys.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const read=async path=>{const raw=await readFile(path),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;};
const original=await readFile(new URL("../docs/evidence/package-repair-f3376a0/rust-dials-control.json",import.meta.url));assert.equal(sha256(original),"b215d1bbe7a1edb7ff175f0bb141f251de267c42e3d48ee96007a5b8f5a3f94f");const control=JSON.parse(original),records={};let sources,provenance,registry;
for(const route of dialsRoutes)
{
	const r=await read(join(root,route+"-repair/origin.json"));assert.deepEqual([r.product,r.verifier,r.route],[product,p.verifier,route]);if(sources)
	{assert.deepEqual(r.sources,sources);assert.deepEqual(r.provenance,provenance);assert.deepEqual(r.registry,registry);}else
	{sources=r.sources;provenance=r.provenance;registry=r.registry;}
	records[route]={group: r.group,trials: r.trials,data: r.data,opened: r.opened,stock: await read(join(root,"stock-"+route+"-repair.json"))};
}
const result={schemaVersion: 1,scope: rustDialsScope,product,verifier: p.verifier,sources,provenance,registry,records};const cases=rustDialsCases(control,result,new Set());assert.equal(cases.length,2);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified both stock repaired Rust Dials signatures "+sha256(raw));
