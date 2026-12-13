/** Join six independently verified stock deployments without counting toolchains or relocations as extra positions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkSignatureApplication,signatureImage} from "./lib/repaired-signature-applications.mjs";
import {checkSignatureCaptures,signatureControl} from "./lib/repaired-signature-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [family,stage,runs,dest,...rest]=process.argv.slice(2);assert.ok(dest&&!rest.length);
const old=await signatureControl(family),cert=JSON.parse(await readFile(join(stage,"producer.json")));
if(cert.product===old.product)assert.deepEqual(cert,old);else{
	assert.deepEqual([cert.family,cert.product,cert.verifier,cert.hosted.run,cert.hosted.job],[family,workshopPackageProduct,"cff98c930313f69936d89a811767d386046ab639",49057311340,150900417436]);assert.equal(cert.captureHash,checkSignatureCaptures(cert.captures,cert.rows,old));
}
const records=[],repo=fileURLToPath(new URL("..",import.meta.url)),producer=sha256(canonicalJson(cert));
for(const row of cert.rows){
	const k=row.profile==="wit-wasi"?"wit":"native",test=execFileSync("git",["-C",repo,"show",(cert.harness??cert.product)+":tests/"+family+"-"+k+"-installed.test.mjs"]);
	const b=await readFile(join(runs,[family,row.route,row.profile].join("-")+".json")),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));
	checkSignatureApplication(family,cert,row,r,test);records.push(r.application);
}
assert.equal(records.length,6);
const out=canonicalJson({schemaVersion:1,family,product:cert.product,hosted:cert.hosted,producer,image:signatureImage,records});
await writeFile(dest,out,{flag:"wx"});console.log(family,"six independent stock SDK deployments verified:",sha256(out));
