/** @file Ruby iterator preflight and invocation checks are not installed repaired-release evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {rubyDialsOriginal} from "../scripts/lib/ruby-dials-original.mjs";
import {rubyDialsPins,rubyDialsBuildOptions} from "../scripts/lib/repaired-ruby-dials.mjs";
import {assertRepairedDialsSources} from "../scripts/lib/repaired-managed-dials-build.mjs";
import {dialsSites,dialsRoutes} from "../scripts/lib/candidate-dials.mjs";
test("the independent Ruby iterator review has the original archived bytes and all three synchronous protocols",()=>{
	const raw=readFileSync(new URL("../tests/fixtures/candidate-ruby-immediate/Dials.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),rubyDialsPins.review);assert.equal(dialsSites(ir,"rubygems").length,3);
});
test("Ruby compiler pins retain the authenticated original package, tree and elaboration on both author routes",()=>{
	const old=rubyDialsOriginal();for(const route of dialsRoutes)
	{
		const p=rubyDialsPins[route],s=old.routes[route].trials[0].semantic;assert.deepEqual([p.tree,p.receipt,p.elaboration,p.archive,rubyDialsPins.review],[s.tree,s.receipt,s.elaboration,s.package.artifacts[0].sha256,s.ir]);
	}
});
test("every original Ruby caller, producer and Lean source stays unchanged except the explicitly inspected shared C/C++ path helper",()=>{
	const old=rubyDialsOriginal(),sources={...old.routes["ordinary-source"].group.sources,"tests/helpers/native-effect-consumers.mjs": "3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"};assertRepairedDialsSources(sources,rubyDialsPins.controlSources);assert.equal(sha256(canonicalJson(sources)),rubyDialsPins.sources);
	const changed={...sources,"tests/fixtures/native-immediate-cursor/consumer.rb": "0".repeat(64)};assert.throws(()=>assertRepairedDialsSources(changed,rubyDialsPins.controlSources));
});
test("the actual Lake capture is forwarded and neither stale snapshots nor compiler caching can be substituted",()=>{
	for(const route of dialsRoutes)
	{
		const prepared={projectRoot: "/source",lakeSnapshot: {sha256: rubyDialsPins[route].snapshot}},o=rubyDialsBuildOptions(prepared,route,"/output");assert.equal(o.lakeSnapshot,prepared.lakeSnapshot);assert.deepEqual([o.targets,o.cache],[["rubygems"],{policy: "off",directory: null}]);assert.throws(()=>rubyDialsBuildOptions({...prepared,lakeSnapshot: {sha256: "0".repeat(64)}},route,"/output"));
	}
});
