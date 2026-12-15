/** @file Read two field keys only after matching the compact receipt to separately authenticated producer facts. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {pairHash} from "./candidate-rust-pair-archives.mjs";
import {rustPairOrders,rustPairOutput} from "./candidate-rust-pair-inputs.mjs";
import {rustPairOrigin,rustPairSpec} from "./candidate-rust-pair-replay.mjs";
import {rustPairAuthority,rustPairReceiptHash,rustPairVerification} from "./candidate-rust-pair-verification.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
const digest=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Derive verified Rust pair positions from the installation receipt.
 *
 * @param r - Installation evidence for the selected release.
 * @param authority - Independent producer and upload records.
 */
export function rustPairReceiptKeys(r,authority)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.hosted],[1,"installed-rust-gauge-pair-fields",corpusCandidate,rustPairSpec.verifier,{...rustPairOrigin,attempt: 1}]);
	assert.deepEqual([r.comparison,r.log,r.upload],[authority.comparison,authority.log,authority.upload]);
	const {comparison: c,semantic,fresh}=r.records,{releases,clients,crates}=semantic,{ordinary,reviewed,peer}=releases;
	assert.equal(pairHash(c),r.comparison);assert.deepEqual([c.candidate,c.verifier,c.tools],[r.candidate,r.producer,r.tools]);
	assert.equal(pairHash(c.inputs),"85088864a31d02f968ed9197f653128731048c4e8c5b01133248e56678e6ba7f");
	assert.deepEqual(Object.keys(releases).sort(),["ordinary","peer","reviewed"]);
	for(const k of ["receipt","source","componentIdentity"])assert.equal(new Set([ordinary[k],reviewed[k],peer[k]]).size,3);
	assert.equal(peer.contract,null);assert.equal(peer.source,c.inputs.peer.tree);
	const routeHashes={},keys=[],expected={};
	for(const f of Object.values(releases))
	{
		assert.deepEqual(f.runtime,peer.runtime);assert.equal(f.support,peer.support);assert.equal(f.compiler,peer.compiler);
		for(const a of [f.runtime,f.component])
		{digest(a.sha256);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);const m=a.path.match(/^archives\/([\w.+-]+\.crate)$/u);assert.ok(m);
			expected[a.sha256+".crate"]={name: m[1],bytes: a.bytes};}
	}
	assert.deepEqual(crates,expected);assert.equal(Object.keys(crates).length,4);
	assert.deepEqual(Object.keys(fresh).sort(),["ordinary","reviewed"]);assert.deepEqual(Object.keys(clients).sort(),Object.keys(fresh).sort());
	for(const route of ["ordinary","reviewed"])
	{
		const f=releases[route],calls=clients[route],a=fresh[route];assert.equal(f.source,c.inputs.history.default[route].tree);assert.equal(f.reviewed,route==="reviewed"?c.inputs.reviewedInput:null);
		assert.deepEqual(f.contract,{record: "lean:Gauge.Pair",fields: ["lead","spare"],member: "host:meter.Box",operation: "lean:Gauge.flip",position: "field"});
		assert.deepEqual(calls.map(o=>o.order),rustPairOrders);assert.deepEqual(a.calls,calls);digest(a.binary);
		for(const call of calls)
		{
			const {order,graph}=call;digest(graph.registry);digest(graph.lock);assert.equal(graph.provider,"1.0.0-r"+f.support);
			assert.deepEqual(call,{order,graph,client: c.inputs.clients.rust.sha256,cold: rustPairOutput(order),relocated: rustPairOutput(order),wrongOwnerRejected: true});
		}
		assert.deepEqual(calls[0].graph,calls[1].graph);routeHashes[route]=pairHash({workshop: f,peer,clients: calls});
		keys.push("rust/host-object/"+(route==="ordinary"?"ordinary-source":"reviewed-ir")+"/field");
	}
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);
	for(const t of c.trials)
	{
		digest(t.original.tap);assert.deepEqual(Object.keys(t.original.binaries).sort(),["ordinary","reviewed"]);Object.values(t.original.binaries).forEach(digest);
		assert.equal(t.semantic,pairHash(semantic));assert.deepEqual(t.routes,routeHashes);assert.deepEqual(t.routes,authority.builds[t.pass]);
	}
	return keys;
}
/**
 * Add the Gauge and Inspector positions to the candidate matrix.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addRustPairCells(exact,ledger,read)
{
	if(ledger.rustPairFields)assert.deepEqual(ledger.rustPairFields.verification,rustPairVerification);
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {"rust-pair-fields": ["rustPairFields",rustPairReceiptHash]},prefix: "",keys: r=>rustPairReceiptKeys(r,rustPairAuthority)});
}
