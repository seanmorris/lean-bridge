/** @file Distinct public C/C++ source routes must not acquire coverage from sibling SDK fixtures. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {nativeSiteBuilds,nativeSiteControl,nativeSitePins} from "../scripts/lib/repaired-native-site-builds.mjs";
test("both original host APIs and author routes remain distinct across ten native SDK suites",async()=>{
	const ids=new Set();
	for(const suite of Object.keys(nativeSitePins))
	{
		const old=await nativeSiteControl(suite),rows=old.rows;
		for(const id of old.positions)
{assert.ok(!ids.has(id),id);ids.add(id);}
		const captures=["first","second"].flatMap(pass=>["ordinary-source","reviewed-ir"].map(route=>{
			const both=rows.filter(r=>r.path===route),{tree,binding,runtime,receipt}=both[0];
			return {
				pass
				, route
				, tree
				, binding
				, runtime
				, receipt
				, author: sha256(pass+route+"author")
				, output: sha256(pass+route+"output")
				, targets: ["c","cpp"]
				, cache: {policy: "off",directory: null}
				, archives: both.map(r=>r.archive.sha256)};
		}));
		assert.match(nativeSiteBuilds(captures,rows,old),/^[0-9a-f]{64}$/u);
		for(const mutate of [
			(c,r)=>{r[0].caller=r[1].caller;}
			, (c,r)=>{r[0].sites=[];}
			, c=>{c[2].author=c[0].output;}
			, c=>{c[1].archives=c[0].archives;},c=>{c[0].cache.policy="use";}
		]){
			const c=structuredClone(captures),r=structuredClone(rows);mutate(c,r);assert.throws(()=>nativeSiteBuilds(c,r,old));
		}
	}
	assert.equal(ids.size,72);
});
