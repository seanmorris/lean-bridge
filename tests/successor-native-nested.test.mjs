/** @file Nested deployment credit requires four actual host/route records and excludes proof results. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedDeploymentPositions,nestedHosts,nestedReference,nestedRoutes,nestedTrees} from "../scripts/lib/successor-native-nested.mjs";

test("the checked-record deployment covers twenty precise positions, and never a returned proof",async ()=>{
	const rows=[];
	for(const route of nestedRoutes)
	{
		const old=await nestedReference(route);
		for(const profile of nestedHosts)
		{
			const {source: caller,header,positions: sites}=old.callers[profile],a=old.facts.packages.find(p=>p.profile===profile).artifact;
			rows.push({path: route==="ordinary"?"ordinary-source":"reviewed-ir",profile,caller,header,sites,tree: nestedTrees[route],archive: a,model: old.build.modelSha256,binding: old.build.bindingIrSha256,receipt: old.build.receiptSha256,checks: old.facts.counts[profile].checks,stdout: sha256(canonicalJson(old.facts.counts[profile])),runtime: old.callers[profile].runtime,manifest: sha256(profile)});
		}
	}
	const ids=await nestedDeploymentPositions(rows);assert.equal(ids.length,20);assert.ok(ids.includes("cpp/proof/reviewed-ir/field"));assert.ok(ids.every(id=>!id.endsWith("proof/reviewed-ir/result")));
	for(const change of [
		r=>r.pop()
		, r=>{r[0].sites.push("proof/result");}
		, r=>{r[2].tree=r[0].tree;}
		, r=>{r[1].stdout=r[0].stdout;}
		, r=>{r[3].archive=r[1].archive;}
		, r=>{r[1].receipt=r[3].receipt;}
	]) {
		const bad=structuredClone(rows);change(bad);await assert.rejects(nestedDeploymentPositions(bad));
	}
});
