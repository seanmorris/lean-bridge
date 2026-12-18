/** @file Require the original Ledger and Ticket receipts as well as independent host executions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkLedgerFaults,faultDigest} from "./candidate-ledger-fault-contract.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
export const faultClientSources={
	"calls.mjs": "0ae48ea97c29518cf2e2230855411bb86f33b45fa67fd974e5d7f0ef42e3b524"
	, "consumer.mts": "fb3725c62c5f9cd913b443095fcf25ba1ddb970696e5a8edf97e11616cdd55a1"
	, "react.mjs": "fa3e62f08df51db430c96216755e4357df618ada922e4f9370231710952d457a"
	, "loaders.mjs": "0ba919bdb3d4f2bbab9a30012fad34cf0da6f99db95399ea4712c1d41c396ad4"
	, "use.mjs": "f7d1d91864e2023b60cfc72bf5959589e4bb524e934f2dd1ca28e9d375168260"
};
export const faultEntrySources={
	"index.html": "6e8a68a7d1e89f3c00c72c4e01b49710d901b5400054ff18a3ff408477c8301c"
	, "ledger-fault-page.mjs": "f0de84cdff69d71c9e8f965eb631c9cca1666d64493e62fa5e72b4ab19876a76"
	, "ledger-fault-worker.mjs": "ec116f5273d47a871e3b486f98e0e88fab1a54fb5f7913bff9aeae20a22f2a7b"
};
/**
 * Distinguish a node-only replay from the original fully hosted result. Do not
 * accept an aggregate count in place of any realm or import-order observation.
 *
 * @param hosted - Uploaded consumer report.
 * @param local - Independent replay from the parents' original four releases.
 * @param parents - Compact Ledger and Ticket receipts already replayed separately.
 * @param verifier - Exact hosted verifier revision.
 */
export function checkLedgerPeerResults(hosted,local,parents,verifier)
{
	assert.deepEqual([hosted.schemaVersion,hosted.scope,hosted.candidate,hosted.verifier],[1,"installed-npm-ledger-faults",corpusCandidate,verifier]);
	assert.deepEqual([local.schemaVersion,local.scope,local.candidate],[1,"npm-ledger-faults-node-only",corpusCandidate]);
	assert.deepEqual(Object.keys(parents).sort(),["npm-ledger","npm-ticket"]);
	const expected=Object.fromEntries(Object.entries(parents).map(([k,p])=>{
		assert.equal(p.scope,"installed-"+k);assert.equal(p.candidate,corpusCandidate);
		return [k,{receipt: sha256(canonicalJson(p)),hosted: p.hosted}];
	}));
	for(const r of [hosted,local])
	{assert.deepEqual(r.parents,expected);assert.deepEqual(r.rows.map(x=>x.route),["ordinary","reviewed"]);}
	for(const [i,h] of hosted.rows.entries())
	{
		const l=local.rows[i],{facts}=parents["npm-ledger"].rows[i],peer=parents["npm-ticket"].rows[i];
		assert.equal(facts.route,h.route);assert.equal(peer.route,h.route);
		assert.equal(facts.core,peer.main);assert.equal(facts.runtime.sha256,peer.runtime);assert.equal(facts.runtimeIdentity,peer.runtimeIdentity);
		for(const row of [h,l])
		{
			assert.deepEqual(row.receipts,[facts.receipt,peer.receipt]);
			assert.deepEqual(row.archives,[facts.component.sha256,peer.component,peer.runtime]);
			assert.equal(row.runtimeIdentity,peer.runtimeIdentity);assert.deepEqual(row.sources,faultClientSources);
		}
		assert.equal(l.browsers,undefined);assert.equal(l.wasm,undefined);assert.equal(l.entry,undefined);
		assert.deepEqual(h.entry,faultEntrySources);Object.values(h.entry).forEach(hash);Object.values(h.sources).forEach(hash);
		const wasm=[facts.wasm,peer.core,peer.main,faultDigest].sort();assert.deepEqual(h.wasm,wasm);assert.equal(new Set(wasm).size,4);
		checkLedgerFaults(h.host,h.browsers);checkLedgerFaults(l.host,undefined,true);
		assert.deepEqual({...l.host,node: h.host.node},h.host);
	}
}
