/** @file Exercise parity decisions in memory: observing the same delivered bytes doesn't prove a name-only browser install. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compareNpmCorpusDeliveries} from "../scripts/lib/repaired-npm-corpus-parity.mjs";
import {repairedNpmLane} from "../scripts/lib/successor-npm-corpus.mjs";

test("six releases compare separately; changing client tooling does not change package bytes",()=>{
	const lane=repairedNpmLane,path="docs/evidence/successor-c601940/npm-corpus-hosted.json";let raw;
	try
	{raw=readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
	{if(error.code!=="ENOENT")throw error;raw=execFileSync("git",["show","HEAD:"+path],{maxBuffer: 4<<20});}
	const earlier=JSON.parse(raw);assert.throws(()=>compareNpmCorpusDeliveries(raw,earlier));
	const input=structuredClone(earlier),h=input.hosted;
	input.scope="repaired-npm-original-corpus-before-named-clients";input.product=lane.artifactProduct;input.verifier=lane.verifier;
	h.runId=lane.run;h.job={id: lane.job,name: lane.title};h.artifact.name="candidate-npm-corpus-"+input.product+"-"+input.verifier;
	for(const d of Object.values(input.documents))
	{
		if(d.candidate)d.candidate=input.product;
		if(d.verifier)d.verifier=input.verifier;
		if(d.hosted)d.hosted=structuredClone(h);
	}
	const comparison=compareNpmCorpusDeliveries(raw,input);assert.equal(comparison.rows.length,6);
	assert.ok(comparison.rows.every(r=>r.identicalDelivery&&!r.mismatches.length));assert.equal(comparison.positions,undefined);
	input.documents["npm-strict-records"].routes[1].compilerSha256="a".repeat(64);
	const changed=compareNpmCorpusDeliveries(raw,input).rows.filter(r=>r.mismatches.length);
	assert.deepEqual(changed.map(r=>[r.fixture,r.route,r.identicalDelivery,r.mismatches]),[["records","reviewed-ir",true,["compiler"]]]);
	input.documents["npm-strict-records"].routes[1].resolved.direct["@lean-bridge/runtime"]="*";
	assert.throws(()=>compareNpmCorpusDeliveries(raw,input));assert.throws(()=>compareNpmCorpusDeliveries(Buffer.concat([raw,Buffer.from(" ")]),input));
});
