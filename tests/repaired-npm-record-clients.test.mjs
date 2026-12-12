/** @file Only interpreter patch identities may differ in a fresh five-host record rehearsal. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareRecordClients,checkRecordClientTrace} from "../scripts/lib/repaired-npm-record-clients.mjs";
import {recordReceiptPins} from "../scripts/lib/successor-npm-record-inventory.mjs";
import {recordLane,repairedRecordProducer} from "../scripts/lib/successor-npm-record-origin.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {checkRecordHistoricalControl,compareRepairedRecords} from "../scripts/lib/repaired-npm-record-deliveries.mjs";
import {repairedRecordInventory} from "../scripts/lib/repaired-npm-record-inventory.mjs";
import {recordBuildFingerprints} from "../scripts/lib/repaired-npm-record-inputs.mjs";
const evidence=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
for(const [suite,expected,routes] of [["direct-proof",20,2],["nested-records",50,4]])test(suite+": independent repaired installs on five hosts contribute only unique, exercised positions",()=>{
	const old=evidence("successor-c601940/npm-"+suite+"-hosted.json"),base="package-repair-f3376a0/npm-";
	const c=evidence(base+suite+"-install-control.json"),corpus=evidence(base+"original-corpus.json"),r=evidence(base+suite+".json");
	const check=(receipt,seen=new Set())=>repairedRecordInventory(suite,old,c,corpus,receipt,seen);
	const {positions,deliveries}=check(r);assert.equal(new Set(positions).size,expected);assert.equal(deliveries.length,routes);
	for(const v of deliveries)assert.deepEqual(v.changed,[]);
	assert.throws(()=>check(c));assert.throws(()=>check(old));assert.throws(()=>check(r,new Set([positions[0]])));
	const d=JSON.parse(r);d.independent={};assert.throws(()=>compareRepairedRecords(old,corpus,d));
});
for(const [suite,pin] of [["direct-proof","c8a99cf9757031e8d2d50338fa098775038f4a618e9eff2437927f398700f9c9"],["nested-records","226acfeb09b8dd655e4608bca0b861885a3dcfe85fb0ac6dadf7d1d08b51f743"]])test(suite+": the real control matches each earlier route but does not qualify the repair",()=>{
	const old=evidence("successor-c601940/npm-"+suite+"-hosted.json"),raw=evidence("package-repair-f3376a0/npm-"+suite+"-install-control.json"),r=JSON.parse(raw);
	assert.equal(sha256(raw),pin);
	checkRecordHistoricalControl(old,r);const bad=structuredClone(r),[a,b]=Object.keys(bad.independent);bad.independent[a]=bad.independent[b];assert.throws(()=>checkRecordHistoricalControl(old,bad));
	assert.throws(()=>compareRepairedRecords(old,evidence("package-repair-f3376a0/npm-original-corpus.json"),r));
});
for(const suite of Object.keys(recordReceiptPins))test(suite+": compare all variants and their anchored repaired runtime before assigning sites",()=>{
	const old=evidence("successor-c601940/npm-"+suite+"-hosted.json"),corpus=evidence("package-repair-f3376a0/npm-original-corpus.json"),fixture=JSON.parse(old);
	// In-memory validator fixture; no upload or qualification is produced by this test.
	Object.assign(fixture,{scope: "repaired-installed-npm-record-contract",candidate: workshopPackageProduct,verifier: repairedRecordProducer,fingerprint: recordBuildFingerprints[suite]});
	Object.assign(fixture.hosted,{run: 49004822731,job: 150729815292,upload: 1});Object.assign(fixture.checked,{candidate: fixture.candidate,verifier: fixture.verifier});
	fixture.independent={};for(const row of fixture.checked.rows)
	{
		row.accepted.producerCommit=fixture.candidate;if(Object.hasOwn(row.accepted,"consumerCommit"))row.accepted.consumerCommit=fixture.candidate;
		if(suite==="nested-records")row.original=sha256(canonicalJson(row.accepted));
		fixture.independent[row.route]=compareRecordClients(row.clients,row.clients);
	}
	const check=v=>compareRepairedRecords(old,corpus,v);assert.equal(check(fixture).positions.length,suite==="direct-proof"?20:50);
	for(const change of [
		v=>{v.checked.rows.reverse();}
		, v=>{v.checked.rows[0].facts.sourceTree=v.checked.rows[1].facts.sourceTree;}
		, v=>{delete v.independent[v.checked.rows[0].route];}
		, v=>{v.checked.rows[0].facts.runtime=v.log;}
		, v=>{v.hosted.job=JSON.parse(old).hosted.job;}
	]){
		const bad=structuredClone(fixture);change(bad);assert.throws(()=>check(bad));
	}
});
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
