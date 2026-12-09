/** @file Admit only the specific field or iterator exercised in each authenticated npm release and supplement. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkGapReceipt} from "./candidate-npm-gap-receipt.mjs";

const suites={
	Workshop: {property: "npmWorkshopCursor",name: "npm-workshop-cursor",shape: "async-iterator",position: "signature",run: 48193527128,job: 147927230525,compact: "bfe80d99083d0d29d4a199dc78004e5b477dfc1a95fadb71c60d4271248525de",report: "9e99d0c7e802c39fe291ec8f654cc3628b685dde81fe67fe2cd1c08ea5290769",log: "2ae10a39bdce61ee2865ae0496397bf4c111f6fa2472a462bf6a21c1b5938373"}
};
/**
 * Add ten positions per admitted module; no map writes happen until the package and every host are validated.
 *
 * @param map - Existing required positions.
 * @param ledger - Candidate release evidence pins.
 * @param read - Canonical receipt reader.
 */
export function addNpmGapCells(map,ledger,read)
{
	const additions=new Map();
	for(const [module,s] of Object.entries(suites))
	{
		const pin=ledger[s.property];if(!pin) continue;
		assert.equal(ledger.candidate,corpusCandidate);const raw=read(s.name),r=JSON.parse(raw),o=r.report.original;
		assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
		assert.deepEqual([r.schemaVersion,r.scope,r.module,r.log],[1,"replayed-npm-gap",module,s.log]);
		assert.deepEqual(r.hosted,{run: s.run,job: s.job,attempt: 1,conclusion: pin.conclusion,upload: pin.upload});
		assert.ok(["success","failure"].includes(pin.conclusion));assert.notEqual(r.hosted.upload.id,o.upload);assert.notEqual(r.hosted.upload.digest,o.digest);
		assert.deepEqual({id: o.upload,bytes: o.bytes,digest: o.digest},pin.producerUpload);
		checkGapReceipt(module,r.report,r.local);assert.equal(sha256(canonicalJson(r.report)),s.report);assert.equal(pin.sha256,s.compact);
		const keys=npmContractProfiles.flatMap(profile=>["ordinary-source","reviewed-ir"].map(route=>[profile,s.shape,route,s.position].join("/")));
		assert.equal(new Set(keys).size,10);for(const k of keys)
		{assert.ok(!map.has(k) && !additions.has(k),k);additions.set(k,{evidence: s.name,voComment: pin.voComment});}
	}
	for(const [k,v] of additions) map.set(k,v);return additions.size;
}
