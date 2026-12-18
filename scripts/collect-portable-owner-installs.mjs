/** @file Collect actual repaired Claim stock executions only after their authenticated compiler and package handoffs exist. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {fieldHosts,fieldRoutes} from "./lib/candidate-portable-owned-fields.mjs";
import {portableOwnerProducer,portableOwnerControlHash,checkPortableOwnerInstalls} from "./lib/portable-owner-installs.mjs";
const [root,out,...extra]=process.argv.slice(2);assert.ok(root&&out&&!extra.length);
const read=async p=>{const raw=await readFile(p),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return r;};
const controlRaw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/portable-owner-controls.json",import.meta.url));assert.equal(sha256(controlRaw),portableOwnerControlHash);const control=JSON.parse(controlRaw),routes={};let origin;
for(const route of fieldRoutes)
{
	const r=await read(join(root,route+"-repair/origin.json"));assert.deepEqual([r.product,r.route],[product,route]);assert.equal(r.receipt,sha256(canonicalJson(r.rows.first.packageSetReceipt)));
	if(origin)assert.deepEqual(r.origin,origin);else origin=r.origin;
	const hosts={};for(const host of fieldHosts)hosts[host]=await read(join(root,route+"-repair-"+host+".json"));
	routes[route]={authority: r.authority,receipt: r.rows.first.packageSetReceipt,dependencies: r.dependencies,opened: r.opened,hosts,builds: r.captures,rows: r.rows};
}
const result={schemaVersion: 1,scope: "stock-repaired-portable-claim-fields",product,verifier: portableOwnerProducer.verifier,original: portableOwnerControlHash,inputs: control.inputs,origin,routes};checkPortableOwnerInstalls(control,result);
const raw=canonicalJson(result);await writeFile(resolve(out),raw,{flag: "wx"});console.log("Verified all repaired stock portable Claim fields "+sha256(raw));
