/** @file Authenticate Rust worker sources and relate the producer's installed callers to independent observations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rustWorkerOutput} from "./candidate-rust-worker-client.mjs";

export const rustWorkerRoutes=["ordinary","reviewed","peer"];
export const rustWorkerClientHash="7b362e88b182155dc9c9c954ab2f27eeb9c6306f95fa5c93d9a87c43022dc8d2";
const paths=[
	"LICENSE"
	, "scripts/warm-rust-task-deps.mjs"
	, "src/backends/rust/task-component.lock"
	, "src/backends/rust/task-runtime/Cargo.toml"
	, "src/backends/rust/task-runtime/Cargo.lock"
	, ...["Workshop.lean","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json","lean-toolchain"].map(n=>"tests/fixtures/cpp-host-workshop/"+n)
	, ...["Jobs.lean","cargo-effects.lean.in","consumer.rs","effects.rs"].map(n=>"tests/fixtures/static-host-workers/"+n)
	, "tests/fixtures/rust-host-members/archives.rs"
	, ...["rust-host-packages","rust-host-publish","rust-task-install","static-worker-project","native-host-import-check","native-effect-consumers"].map(n=>"tests/helpers/"+n+".mjs")
].sort();
/**
 * Verify the exact authored project and the compiler-facing and installed tests from the candidate.
 *
 * @param read - Reader supplying bytes at the immutable candidate revision.
 * @param repair - Use the repaired producer and verification records instead of the original control.
 */
export async function rustWorkerInputs(read,repair=false)
{
	const inputs={};for(const p of paths)inputs[p]=sha256(await read(p));
	// The common tool helper changed its C/C++ relocation branch. The Rust fixtures and calls did not.
	assert.equal(sha256(paths.map(p=>p+"\0"+inputs[p]+"\n").join("")),repair?"0cf0032ff797cf19e4dea048450af8cc8e6d28e2c9f6fbb55dfb318f54b34e39":"df176ff3f777cd343b6a6d1db2d3570c8175cdc6d6ae443b65e266f6db2e2f5a");
	return inputs;
}
const executions=[
	{mode: "workers",observations: ["object positions: immediate Box identity; callback received Box and returned the original Dial","worker checks passed: exact identity, errors, reentry, cancellation, wake and cleanup"]}
	, {mode: "panic-worker",observations: ["worker checks passed: panic retirement and cleanup"]}
];
/**
 * Match both original candidate clients and the new release-only client against the verified crates.
 *
 * @param trial - Releases, original installed observations and the independent program results.
 * @param tap - Unmodified terminal output of the original candidate suite.
 * @param inputs - Independently authenticated candidate source identities.
 */
export function rustWorkerTrial(trial,tap,inputs)
{
	const {releases,original,clients}=trial,lines=tap.toString().trimEnd().split(/\r?\n/u);
	const once=s=>assert.equal(lines.filter(line=>line===s).length,1,s);
	once("ok 1 - ordinary and reviewed Rust worker archives run offline through one exact Cargo provider");
	for(const s of ["TAP version 13","1..1","# tests 1","# pass 1","# fail 0","# cancelled 0","# skipped 0","# todo 0"])once(s);
	assert.deepEqual(Object.keys(releases).sort(),[...rustWorkerRoutes].sort());
	const routes=["ordinary","reviewed"];for(const obj of [original,clients])assert.deepEqual(Object.keys(obj).sort(),routes);
	const domain=inputs["tests/fixtures/rust-host-members/archives.rs"],observations={};
	for(const route of routes)
	{
		const observed=original[route],client=clients[route],r=releases[route],ev=client.evidence;
		assert.equal(observed.route,route);assert.deepEqual(observed.executions,executions);
		assert.deepEqual(observed.sources,{"main.rs": inputs["tests/fixtures/static-host-workers/consumer.rs"],"effects.rs": inputs["tests/fixtures/static-host-workers/effects.rs"],"synchronous.rs": domain});
		const selected=[route,"peer"].map(name=>{const p=releases[name];return {name,receipt: p.receipt,component: p.component.sha256,runtime: p.runtime.sha256,bindingIr: p.binding,reviewed: p.reviewed,source: p.source,owner: "rust"};});
		assert.deepEqual(observed.releases,selected);
		// TAP diagnostics use the producer's insertion order. Compare their objects, not a JSON reserialization.
		const diagnostics=lines.filter(s=>s.startsWith("# [{")).map(s=>JSON.parse(s.slice(2)));
		assert.equal(diagnostics.filter(d=>canonicalJson(d)===canonicalJson(selected)).length,1);
		assert.match(client.binary,/^[0-9a-f]{64}$/u);
		for(const k of ["manifest","lock","registry"])assert.match(ev[k],/^[0-9a-f]{64}$/u);
		assert.deepEqual([ev.input,ev.domain,ev.components,ev.provider],[rustWorkerClientHash,domain,[r.component.sha256,releases.peer.component.sha256],"1.0.0-r"+r.support]);
		assert.deepEqual([ev.cold,ev.relocated],Array(2).fill(sha256(rustWorkerOutput)));
		observations[route]=ev;
	}
	// Downstream compiler binaries are retained by hash separately; they are not published archives.
	return {releases,original,observations};
}
