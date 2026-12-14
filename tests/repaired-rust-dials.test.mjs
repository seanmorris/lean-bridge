/** @file Rust iterator preflight and invocation checks are not installed repaired-release evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {rustDialsOriginal} from "../scripts/lib/rust-dials-original.mjs";
import {rustDialsPins,rustDialsBuildOptions} from "../scripts/lib/repaired-rust-dials.mjs";
import {assertRepairedDialsSources} from "../scripts/lib/repaired-managed-dials-build.mjs";
import {dialsSites,dialsRoutes} from "../scripts/lib/candidate-dials.mjs";
import {rustLockPackages} from "./helpers/rust-task-install.mjs";
test("the independent Rust iterator review has the original archived bytes and all three synchronous protocols",()=>{
	const raw=readFileSync(new URL("../tests/fixtures/candidate-rust-immediate/Dials.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),rustDialsPins.review);assert.equal(dialsSites(ir,"cargo").length,3);
});
test("Rust compiler pins retain the authenticated original package, tree and elaboration on both author routes",()=>{
	const old=rustDialsOriginal();for(const route of dialsRoutes)
	{
		const p=rustDialsPins[route],s=old.routes[route].trials[0].semantic;assert.deepEqual([p.tree,p.receipt,p.elaboration,p.archives.component.sha256,rustDialsPins.review],[s.tree,s.receipt,s.elaboration,s.packages.component.artifacts[0].sha256,s.ir]);
	}
});
test("every original Rust caller, producer and Lean source stays unchanged except the explicitly inspected shared C/C++ path helper",()=>{
	const old=rustDialsOriginal(),sources={...old.routes["ordinary-source"].group.sources,"tests/helpers/native-effect-consumers.mjs": "3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"};assertRepairedDialsSources(sources,rustDialsPins.controlSources);assert.equal(sha256(canonicalJson(sources)),rustDialsPins.sources);
	const changed={...sources,"tests/fixtures/native-immediate-cursor/consumer.rs": "0".repeat(64)};assert.throws(()=>assertRepairedDialsSources(changed,rustDialsPins.controlSources));
});
test("the actual Lake capture is forwarded and neither stale snapshots nor compiler caching can be substituted",()=>{
	for(const route of dialsRoutes)
	{
		const prepared={projectRoot: "/source",lakeSnapshot: {sha256: rustDialsPins[route].snapshot}},o=rustDialsBuildOptions(prepared,route,"/output");assert.equal(o.lakeSnapshot,prepared.lakeSnapshot);assert.deepEqual([o.targets,o.cache],[["cargo"],{policy: "off",directory: null}]);assert.throws(()=>rustDialsBuildOptions({...prepared,lakeSnapshot: {sha256: "0".repeat(64)}},route,"/output"));
	}
});
test("Cargo must select the same shared provider through both components, with its exact dependency coordinate",()=>{
	const old=rustDialsOriginal();assert.deepEqual(rustDialsPins["ordinary-source"].archives.runtime,rustDialsPins["reviewed-ir"].archives.runtime);
	for(const route of dialsRoutes)
	{
		const {component,provider}=old.routes[route].trials[0].semantic.packages;assert.deepEqual(component.requires,[{ecosystem: "cargo",name: provider.name,version: provider.version}]);assert.equal(component.runtimeDelivery,"dependency");assert.equal(provider.runtimeDelivery,"provided");
	}
});
test("the synchronous Cargo registry closure is the original crate lock, not the older native graph seed",()=>{
	const lock=readFileSync(new URL("../src/backends/rust/sync-component.lock",import.meta.url));assert.equal(sha256(lock),"462dbe36b9617bef5c9d95b5586f0efa394999fa7e6e346f8ed67e272590757b");const deps=rustLockPackages(lock.toString()).filter(p=>p.source),original=rustDialsOriginal();assert.equal(deps.length,14);
	for(const route of dialsRoutes)assert.deepEqual(original.routes[route].trials[0].semantic.install.resolved.filter(p=>!["dials","lean-bridge-task-runtime"].includes(p.name)),deps);
	assert.equal(deps.find(p=>p.name==="cfg-if").version,"1.0.5");assert.equal(deps.find(p=>p.name==="libc").version,"0.2.191");
});
