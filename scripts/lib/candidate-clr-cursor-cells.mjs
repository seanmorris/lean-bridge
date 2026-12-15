/** @file Credit the primary installed C# enumerator on each authoring route, never the peer. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {clrCursorSources,clrDeliveryDigest,deriveClrCursors} from "./candidate-clr-worker-cursors.mjs";
import {clrDonor} from "./candidate-clr-worker-delivery.mjs";

const id="clr-async-iterator",digest="7a0d4bf093c65d1884b32849218446096ac5285396d98936cd316b6fb5b5fa0d";
/**
 * Register verified positions for C# asynchronous cursor signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addClrCursorCells(exact,ledger,read)
{
	const pin=ledger.clrAsyncIterator;if(!pin)return 0;
	assert.equal(ledger.candidate,corpusCandidate);
	assert.deepEqual([pin.sha256,ledger.clrWorkers.sha256,ledger.clrWorkerDelivery.sha256],[digest,clrDonor,clrDeliveryDigest]);
	assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const receipt=(name,expected)=>{
		const bytes=read(name),value=JSON.parse(bytes);
		assert.equal(sha256(bytes),expected);assert.equal(bytes.toString(),canonicalJson(value));return value;
	};
	const r=receipt(id,digest),d=receipt("clr-workers",clrDonor),v=receipt("clr-worker-delivery",clrDeliveryDigest);
	const inputs=clrCursorSources(file=>readFileSync(new URL("../../tests/fixtures/dotnet-host-workers/"+file,import.meta.url)));
	const packages=Object.fromEntries(Object.entries(r.routes).map(([k,{site,facade,assembly}])=>[k,{site,facade,assembly}]));
	assert.deepEqual(deriveClrCursors(v,d,packages,inputs),r);
	assert.deepEqual([pin.hosted,pin.comparison,pin.log],[r.hosted,r.comparison,r.log]);
	const keys=["ordinary-source","reviewed-ir"].map(route=>"dotnet/async-iterator/"+route+"/signature");
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence: id,voComment: pin.voComment});
	return keys.length;
}
