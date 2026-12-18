/** @file Require independent compiles and packaged providers for both live Fin author forms. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dependentFinReviewedIr} from "./managed-dependent-fin.mjs";
import {liveConfig} from "../../scripts/lib/successor-dependent-sdks.mjs";
import {checkDependentBuilds,dependentSdkControl} from "../../scripts/lib/repaired-dependent-builds.mjs";
test("both live Fin author forms require independent compiles, packaged providers and check counts for all three hosts",async()=>{
	const old=await dependentSdkControl(),digest=v=>sha256(canonicalJson(v));
	const trials=["ordinary","reviewed"].map(route=>{
		const rr=old.rows.filter(r=>r.route===route),[r]=rr;
		return {route
		, builds: [0,1].map(i=>({
			author: sha256(route+i+"author")
			, output: sha256(route+i+"output")
			, route
			, tree: r.tree
			, binding: r.binding
			, runtime: r.runtime
			, receipt: r.receipt
			, cache: {policy: "off",directory: null}
			, config: digest(liveConfig)
			, review: route==="reviewed"?digest(dependentFinReviewedIr()):null
			, packages: rr.map(row=>({name: "dependentfin",version: "1.0.0",profile: row.profile,archive: row.archive}))}))};
	});
	const check=(t,r)=>checkDependentBuilds(t,r,old);assert.equal(check(trials,old.rows),digest(trials));
	for(const edit of [
		(t,r)=>r.pop()
		, (t,r)=>r[0].checks++
		, (t,r)=>r[0].deployments[0].moved.providers["libdependentfin.so"].file="stale/libdependentfin.so"
		, t=>t[1].builds.pop()
		, t=>t[0].builds[1].output=t[0].builds[0].output
		, t=>t[1].builds[1].packages[2].archive.bytes--
		, t=>t[1].builds.forEach(b=>b.review=null)
		, t=>t[0].builds.forEach(b=>b.cache.policy="read")
	]){const t=structuredClone(trials),r=structuredClone(old.rows);edit(t,r);assert.throws(()=>check(t,r),undefined,String(edit));}
});
