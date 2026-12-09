/** @file The verified first WIT installation may never stand in for the independent rebuild. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addOwnedWitCells,ownedWitPositions} from "../../scripts/lib/candidate-owned-wit-positions.mjs";

const load=p=>readFileSync(new URL("../../docs/evidence/"+p,import.meta.url)),first=load("candidate-226b7fe8/owned-wit-first.json"),base=JSON.parse(first);
const old=load("candidate-95fcc027/wit.json"),job=base.hosted.job,artifact=base.hosted.artifact;
const b={run:base.hosted.runId,job:job.id,upload:artifact.id,bytes:artifact.bytes,zip:artifact.sha256,acceptance:sha256(first)};
test("the first WIT installation and a byte-identical previous release are not a second candidate build",()=>{
	const pins={candidate:base.candidate,builds:[b,b],comparison:sha256(old)};
	assert.throws(()=>ownedWitPositions(pins,[first,first],old));
	const c=JSON.parse(old); c.candidate=base.candidate;
	c.builds=Array.from({length:2},()=>({runId:b.run,jobId:b.job,artifactId:b.upload,zipSha256:b.zip,attempt:1,runner:job.runnerName,acceptanceSha256:b.acceptance}));
	const modified=Buffer.from(canonicalJson(c));
	assert.throws(()=>ownedWitPositions({...pins,comparison:sha256(modified)},[first,first],modified),/independent builds/u);
	const exact=new Map();assert.throws(()=>addOwnedWitCells(exact,{candidate:base.candidate,ownedWit:{pins,voComment:6160}},()=>first));
	assert.equal(exact.size,0);
});
