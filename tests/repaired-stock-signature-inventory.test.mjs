/** @file Validate the stock signature inventory against each retained compiler capture. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {signatureControl} from "../scripts/lib/repaired-signature-builds.mjs";
import {stockSignatureControls,repairedStockSignatureCases} from "../scripts/lib/repaired-native-signature-inventory.mjs";
import {repairedDependentSdkCases} from "../scripts/lib/repaired-dependent-sdk-inventory.mjs";
import {dependentSdkControl} from "../scripts/lib/repaired-dependent-builds.mjs";
const read=n=>readFile(new URL("../docs/evidence/package-repair-f3376a0/native-"+n+".json",import.meta.url));
for(const [family,{stem}] of Object.entries({...stockSignatureControls,"dependent-fin": {stem: "dependent"}}))test(family+" requires independent deployments of both products, both author routes and every accepted case",async()=>{
	const control=await read(stem+"-signature-control"),b=await read(stem+"-signature"),record=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(record));
	const fin=family==="dependent-fin",check=(r,c=control,seen=new Set())=>fin?repairedDependentSdkCases(c,r.producer,r.applications,seen):repairedStockSignatureCases(family,c,r.producer,r.applications,seen);
	const ids=await check(record);assert.deepEqual(ids,record.positions);assert.equal(ids.length,stem==="proof"?12:6);
	await assert.rejects(check(record,control,new Set([ids[0]])));
	await assert.rejects(check(record,await read((stem==="optional"?"proof":"optional")+"-signature-control")));
	await assert.rejects(check({...record,producer: fin?await dependentSdkControl():await signatureControl(family)}));
	await assert.rejects(check({...record,applications: JSON.parse(control)}));
	for(const mutate of [
		r=>r.producer.hosted.upload++
		, r=>r.applications.records.shift()
		, r=>r.applications.records.reverse()
		, r=>r.applications.records[0].stages.moved.pkg.providers[Object.keys(r.producer.rows[0].providers)[0]]="installed/lib/foreign.so"
		, r=>r.applications.records[2].stages.installed.pkg.checks++
		, r=>{const p=r.producer;p.captures.at(-1).builds[1].author=p.captures[0].builds[0].author;p.captureHash=sha256(canonicalJson(p.captures));const c={...p};delete c.hosted;delete c.comparison;p.comparison=sha256(canonicalJson(c));}
		, r=>{delete r.producer.taps[fin?"reviewed":"wit/reviewed"];}
	]){const bad=structuredClone(record);mutate(bad);await assert.rejects(check(bad),undefined,String(mutate));}
});
