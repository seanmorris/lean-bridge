/** @file Check portable caller selection, language floors and signature controls. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {stockPortableCaller,stockPortableProgram} from "../scripts/lib/stock-portable-caller.mjs";
import {portableSignatureHistory} from "../scripts/lib/repaired-portable-signature-builds.mjs";
import {checkStockPortableSignatures} from "../scripts/lib/stock-portable-signatures.mjs";
const read=p=>readFile(new URL("../"+p,import.meta.url));
for(const suite of ["defaults","dependent","aliases","variants"])test(suite+" stock clients use exactly the original public and boundary sources",async()=>{
	const packet=["aliases","variants"].includes(suite),history=packet
		?JSON.parse(await read("docs/evidence/candidate-226b7fe8/portable-packet-fields.json")).suites[suite]:await portableSignatureHistory(suite);
	for(const profile of ["python","ruby","rust"])
{
		const c=stockPortableCaller(suite,profile),{source,bounds,policy}=await stockPortableProgram(suite,profile,read);
		for(const route of ["ordinary-source","reviewed-ir"])for(const pass of ["first","second"])
{
			const t=history.records[route][pass].trial,rows=t.clients[profile];assert.equal(rows.length,profile==="python"?2:1);
			for(const r of rows)
{
				assert.deepEqual([sha256(source),sha256(bounds)],[r.source,r.bounds]);
				assert.deepEqual(r.observations,[false,true].map(relocated=>({relocated,outputs: [policy.success+":"+policy.checks+"\n",policy.boundary]})));
				if(c.negative)
{assert.equal(sha256(await read(c.negative)),r.probes.source);assert.equal(typeof policy.checkInstalledRust,"function");}
				else assert.equal(policy.checkInstalledRust,undefined);
}
}
}
});
test("unrecognized signatures or languages cannot select caller paths",()=>{
	for(const bad of ["../defaults","", "constructor"])assert.throws(()=>stockPortableCaller(bad,"python"));
	assert.throws(()=>stockPortableCaller("defaults","constructor"));
});
test("stock default-argument control rejects a substituted upload, missing Python floor, erased Rust errors or lost relocation",async()=>{
	const h=await portableSignatureHistory("defaults"),b=await read("docs/evidence/package-repair-f3376a0/portable-defaults-install-control.json");
	assert.equal(sha256(b),"be3dc723a664edaf834838780000c3dabe741d3cbe2ce4e91c62d08481a9c392");
	const {rows,product}=JSON.parse(b);assert.equal(product,h.candidate);
	assert.deepEqual(await checkStockPortableSignatures("defaults",h,rows),
		["ordinary-source","reviewed-ir"].flatMap(r=>["python","ruby","rust"].map(n=>n+"/optional-parameter/"+r+"/signature")));
	for(const edit of [
		r=>r[0].origin.upload=r[1].origin.upload
		, r=>r[1].applications[0].trials.pop()
		, r=>r[0].applications[2].trials[0].probes.lines.pop()
		, r=>r[1].applications[1].trials[0].observations.pop()
		, r=>r[1].applications[0].trials[0].resolution.requested=["other==1.0.0"]
	]){
		const changed=structuredClone(rows);edit(changed);await assert.rejects(checkStockPortableSignatures("defaults",h,changed));
	}
});
