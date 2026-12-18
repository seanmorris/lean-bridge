/** @file Source and historical controls only. These checks cannot add installed Cargo cells to the ledger. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostRecordInputs} from "./candidate-host-record-inputs.mjs";
const base="docs/evidence/rust-host-record-20261126/";
const sources=[
	"LICENSE"
	, "tests/fixtures/dotnet-host-record/Workshop.lean"
	, "tests/fixtures/php-host-members/Workshop.lean"
	, "tests/fixtures/rust-host-record/consumer.rs"
	, "tests/fixtures/rust-host-record/Inspector.lean"
	, ...["Workshop.lean","consumer.rb","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json","lean-toolchain","nominals.rb","scalars.rb"].map(n=>"tests/fixtures/ruby-host-meter/"+n)
	, ...["native-host-import-check","native-effect-consumers","native-effect-packages","offline-author-cli","rust-host-record-installed","rust-host-installed-app","rust-task-install"].map(n=>"tests/helpers/"+n+".mjs")];
export const rustPairSourcesHash="dd6f481d59e90a6fda598b0387e7f725d20768c009de467b98b03783cb6321d6";
const peerHash="4eb9a3c94cd16022e183bce660fc435a32f049498cf44e4cfc8703455edfb266";
export const rustPairOrders=["workshop-first","peer-first"];
/**
 * Construct the expected Rust client output for this load order.
 *
 * @param order - Expected order of the recorded executions.
 */
export const rustPairOutput=order=>order+": original Rc and error, copied fields, partial export rollback, independent peer retains final owner";
/**
 * Read the Rust application and its frozen dependencies.
 *
 * @param read - Read a retained input by name.
 */
export function rustPairInputs(read)
{
	const inputs=hostRecordInputs("rust",read),digests=Object.fromEntries(sources.map(p=>[p,sha256(read(p))]));
	assert.equal(sha256(canonicalJson(digests)),rustPairSourcesHash,"frozen Rust author, caller, peer or installer changed");
	const peerBytes=read(base+"peer.package-set.json"),peer=JSON.parse(peerBytes);assert.equal(sha256(peerBytes),peerHash);
	assert.equal(peer.profiles[0].id,"native-rust-host-v1");
	const pkg=(r,role)=>{const hits=r.packages.filter(p=>p.role===role&&p.target==="cargo");assert.equal(hits.length,1);return hits[0];};
	const identity=peer.profiles[0].runtimeIdentity,rt=pkg(peer,"runtime"),inspector=pkg(peer,"component");
	assert.deepEqual([inspector.name,inspector.version,rt.name],["inspector","1.0.0","lean-bridge-task-runtime"]);
	for(const route of ["ordinary","reviewed"])
	{
		const r=JSON.parse(read(base+route+".package-set.json")),t=JSON.parse(read(base+route+".execution.json")),w=pkg(r,"component"),shared=pkg(r,"runtime");
		assert.deepEqual([w.name,w.version,r.profiles[0].id,r.profiles[0].runtimeIdentity],["workshop","1.0.0","native-rust-host-v1",identity]);
		assert.deepEqual([shared.name,shared.version,shared.artifacts],[rt.name,rt.version,rt.artifacts]);
		assert.equal(t.peerReceiptSha256,peerHash);assert.deepEqual(t.observations,rustPairOrders.map(order=>({order,observed: rustPairOutput(order)})));
	}
	return {...inputs,sources: digests,peer: {receipt: peerHash,tree: peer.source.treeSha256,runtime: identity}};
}
