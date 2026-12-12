/** @file Only interpreter patch identities may differ in a fresh five-host record rehearsal. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {compareRecordClients,checkRecordClientTrace} from "../scripts/lib/repaired-npm-record-clients.mjs";
import {recordReceiptPins} from "../scripts/lib/successor-npm-record-inventory.mjs";
import {recordLane,repairedRecordProducer} from "../scripts/lib/successor-npm-record-origin.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
for(const [suite,[pin]] of Object.entries(recordReceiptPins))test(suite+": match every source-free execution and dependency in every host",()=>{
	const raw=readFileSync(new URL("../docs/evidence/successor-c601940/npm-"+suite+"-hosted.json",import.meta.url));assert.equal(sha256(raw),pin);
	const origin=recordLane(suite,1,2,true);
	assert.deepEqual([origin.artifactProduct,origin.verifier,origin.requireSuccess,origin.requireAllUploads],[workshopPackageProduct,repairedRecordProducer,true,true]);
	for(const row of JSON.parse(raw).checked.rows)
	{
		const expected=row.clients,local=structuredClone(expected);
		for(const [k,v] of Object.entries(local.profiles))
		{
			if(k.startsWith("node-"))v.node="v22.0.0";
			else for(const x of [...v.browser.executions,...v.phases])x.observation.hostVersion=x.engine==="firefox"?"123.0":"122.1";
		}
		const proof=compareRecordClients(expected,local);checkRecordClientTrace(expected,proof);
		assert.notEqual(proof.hosted,proof.local);assert.throws(()=>checkRecordClientTrace(expected,{...proof,versions: {...proof.versions,node: "v22.1.0"}}));
		for(const change of [
			p=>{p["browser-react"].phases.pop();}
			, p=>{p["browser-worker"].browser.executions[0].lifecycle.live=1;}
			, p=>{p["browser-javascript"].browser.executions[0].observation.results={};}
			, p=>{p["node-typescript"].resolved.direct={};}
			, p=>{p["node-javascript"].relocated=false;}
		]){
			const bad=structuredClone(local);change(bad.profiles);assert.throws(()=>compareRecordClients(expected,bad));
		}
	}
});
