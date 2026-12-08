/** @file Qualify typed failures only after both the recoverable and terminal behavior have receipts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {checkLedgerPeerResults} from "./candidate-ledger-fault-receipt.mjs";
import {addNpmBoundsEffects} from "./candidate-npm-bounds-effects-cells.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
/**
 * Join a separately authenticated fault job to the exact two original package builds.
 *
 * @param exact - Existing inventory cell map.
 * @param ledger - Pinned archives and prior accepted package receipts.
 * @param read - Read a named compact receipt.
 */
export function addLedgerFaultCells(exact,ledger,read)
{
	const pin=ledger.npmLedgerFaults;if(!pin) return 0;
	const name="npm-ledger-faults",origin=fiveProducers[name];assert.ok(origin);
	assert.equal(addNpmBoundsEffects(new Map(),ledger,read,"npm-ledger"),10);
	const parents={};
	for(const [k,p] of [["npm-ledger",ledger.npmLedger],["npm-ticket",ledger.npmTicket]])
	{
		const b=read(k),q=JSON.parse(b);assert.equal(sha256(b),p.sha256);assert.equal(b.toString(),canonicalJson(q));
		assert.equal(q.hosted.upload,p.upload);assert.equal(q.hosted.digest,p.digest);assert.equal(q.candidate,ledger.candidate);parents[k]=q;
	}
	const bytes=read(name),r=JSON.parse(bytes);assert.equal(sha256(bytes),pin.sha256);assert.equal(bytes.toString(),canonicalJson(r));
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.log],[1,"replayed-"+name,ledger.candidate,pin.log]);
	assert.deepEqual(r.hosted,{run: origin.run,job: origin.job,attempt: 1,conclusion: "success",upload: pin.upload,bytes: pin.bytes,digest: pin.digest});
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0 && Number.isSafeInteger(pin.upload) && pin.upload>0);
	assert.ok(Number.isSafeInteger(pin.bytes) && pin.bytes>0 && pin.bytes<2*1024**2);assert.match(pin.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.match(pin.log,/^[0-9a-f]{64}$/u);assert.equal(sha256(canonicalJson(r.report)),pin.report);
	checkLedgerPeerResults(r.report,r.local,parents,origin.verifier);
	const keys=[];for(const p of npmContractProfiles) for(const route of ["ordinary-source","reviewed-ir"]) for(const shape of ["eio","declared-error"]) keys.push([p,shape,route,"signature"].join("/"));
	assert.equal(new Set(keys).size,20);for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
