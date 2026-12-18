/** @file The verified first WIT installation may never stand in for the independent rebuild. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addOwnedWitCells,ownedWitPositions} from "../../scripts/lib/candidate-owned-wit-positions.mjs";
import {addOwnedWitShapeCells,installedOwnedShapePositions} from "../../scripts/lib/candidate-owned-installed-cells.mjs";
import {witClaimApi} from "../../scripts/lib/candidate-owned-installed-shapes.mjs";

const load=p=>readFileSync(new URL("../../docs/evidence/"+p,import.meta.url)),first=load("candidate-226b7fe8/owned-wit-first.json"),base=JSON.parse(first);
const old=load("candidate-95fcc027/wit.json"),job=base.hosted.job,artifact=base.hosted.artifact;
const b={run: base.hosted.runId,job: job.id,upload: artifact.id,bytes: artifact.bytes,zip: artifact.sha256,acceptance: sha256(first)};
test("the first WIT installation and a byte-identical previous release are not a second candidate build",()=>{
	const pins={candidate: base.candidate,builds: [b,b],comparison: sha256(old)};
	assert.throws(()=>ownedWitPositions(pins,[first,first],old));
	const c=JSON.parse(old); c.candidate=base.candidate;
	c.builds=Array.from({length: 2},()=>({runId: b.run,jobId: b.job,artifactId: b.upload,zipSha256: b.zip,attempt: 1,runner: job.runnerName,acceptanceSha256: b.acceptance}));
	const modified=Buffer.from(canonicalJson(c));
	assert.throws(()=>ownedWitPositions({...pins,comparison: sha256(modified)},[first,first],modified),/independent builds/u);
	const exact=new Map();assert.throws(()=>addOwnedWitCells(exact,{candidate: base.candidate,ownedWit: {pins,voComment: 6160}},()=>first));
	assert.equal(exact.size,0);
});

test("the compiled WIT fields and callback sites are attached to their own full and result-only installations",()=>{
	const raw=load("candidate-226b7fe8/owned-wit-sites.json"),s=JSON.parse(raw);
	assert.equal(sha256(raw),"57f1210eac0243cd90f3db6936977dd21becda63299b1fe61e5dd443fd64daf2");
	const summary=base.producer.routes.map((row,i)=>({route: row.route,receiptSha256: row.receiptSha256,checks: row.checks["wit-wasi"],archives: [{sha256: s.rows[i].archive,bytes: row.archiveBytes}]}));
	const check=(sites,b)=>installedOwnedShapePositions("wit",sites,b,[base.producer.reportSha256]);
	const keys=check(s,summary);
	assert.equal(new Set(keys).size,14);
	for(const p of ["ordinary-source","reviewed-ir"])
{
		assert.ok(keys.includes("wit-wasi/resource/"+p+"/result"));assert.ok(keys.includes("wit-wasi/proof/"+p+"/callback-result"));
		assert.ok(!keys.includes("wit-wasi/resource/"+p+"/callback-result"));assert.ok(!keys.includes("wit-wasi/proof/"+p+"/result"));
}
	for(const mutate of [
		(a,b)=>{b[0].receiptSha256=b[1].receiptSha256;}
		, (a,b)=>{b[1].archives[0].bytes++;}
		, a=>{a.rows[1].sites.subtypeField="Grant.weight";}
		, a=>{a.rows[2].contract.callback.reply=null;}
		, a=>{a.rows[3].caller=a.rows[2].caller;}
		, a=>{a.rows[0].contract.fields.push("bounded");}
	]){const a=structuredClone(s),b=structuredClone(summary);mutate(a,b);assert.throws(()=>check(a,b));}
	assert.throws(()=>addOwnedWitShapeCells(new Map(),{candidate: base.candidate,ownedWitSites: {}},()=>raw));
});

test("a wrong WIT host struct or a full interface masquerading as result-only cannot witness proof erasure",()=>{
	const hdr="struct owned_checked_records_wasmtime_claim_t {\n  owned_checked_records_wasmtime_ticket_t holder;\n  mpz_srcptr quota;\n};";
	const wit="resource identity-ticket; claim-for: func(); serial: func(); new-ticket: func();";
	assert.ok(witClaimApi(hdr,wit,false).layout);
	assert.throws(()=>witClaimApi(hdr.replace("mpz_srcptr quota;","unsigned bounded;\n  mpz_srcptr quota;"),wit,false));
	assert.throws(()=>witClaimApi(hdr,wit+" with-claim-callback: func();",false));assert.throws(()=>witClaimApi(hdr,wit,true));
});
