/** @file Authenticate independent builds of specialized declarations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkSpecializationBuilds} from "../scripts/lib/repaired-specialization-builds.mjs";

for(const [cohort,targets] of [["portable",["cargo","pypi","rubygems"]],["managed",["maven","nuget"]]])
{
	test(cohort+" route cannot borrow a build, archive set, author directory or reviewed input",async()=>{
		const {routes}=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+cohort+"-specializations.json",import.meta.url)));
		for(const {route,receipt,sourceTree,binding,model,archives} of routes)
{
			const identity={receipt,sourceTree,binding,model,archives},digest=sha256(canonicalJson(identity));
			const expected={config: sha256("config"),configuration: sha256("semantic-config"),runtime: sha256("runtime"),review: route==="reviewed-ir"?sha256("review"):null};
			const rows=["first","second"].map(pass=>({pass,route,author: sha256(pass+"project"),output: sha256(pass+"release"),cache: {policy: "off",directory: null},targets,identity: digest,...expected}));
			const check=(r,id=identity)=>checkSpecializationBuilds(cohort,route,r,id,expected);
			assert.equal(check(rows).length,4);assert.throws(()=>check(rows,{...identity,archives: archives.slice(1)}));
			for(const mutate of [r=>r.pop(),r=>{r[1].output=r[0].author;},r=>{r[1].cache.policy="on";},r=>{r[0].targets.pop();},r=>{r[0].review=sha256("another review");},r=>{r[1].configuration=r[1].config;}])
{
				const copy=structuredClone(rows);mutate(copy);assert.throws(()=>check(copy));
}
}
	});
}
