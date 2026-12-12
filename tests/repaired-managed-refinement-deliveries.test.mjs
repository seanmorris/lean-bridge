/** @file Real package-manager controls are useful for testing; they must not masquerade as repaired counterparty results. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {managedCallbackParents,checkManagedRefinementInstalls,compareManagedRefinementDeliveries} from "../scripts/lib/repaired-managed-refinement-deliveries.mjs";
import {managedCheckedKeys} from "../scripts/lib/candidate-managed-checked-cells.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
const raw=read("package-repair-f3376a0/managed-refinement-install-controls.json");assert.equal(sha256(raw),"fa41870a25be6b3d71406ca0c08121d7615723dbeb177b1b6da499971f5f732c");
for(const [kind,routes] of Object.entries(JSON.parse(raw).controls))test("both real "+kind+" control restores check all four relocated public clients",()=>{
	const previous=read("candidate-226b7fe8/managed-callback-"+kind+".json"),r=JSON.parse(previous);
	assert.equal(sha256(previous),managedCallbackParents[kind]);assert.ok(managedCheckedKeys(kind,r).length);
	assert.throws(()=>compareManagedRefinementDeliveries(kind,previous,{...r,local: routes}));
	for(const [route,local] of Object.entries(routes))
	{
		const check=local=>checkManagedRefinementInstalls(kind,r.trials[0].packs[route],r.callers,local);check(local);
		for(const mutate of [
			v=>{v.nuget.resolved.requested.Runtime="[1.0.0]";}
			, v=>{v.nuget.relocated="";}
			, v=>{v.nuget.archive=v.composer.archive;}
			, v=>{v.maven.profiles.java.relocated.stdout="";}
			, v=>{v.maven.profiles.kotlin.resolved.direct.push("stdlib");}
			, v=>{delete v.maven.profiles.kotlin.classes["ConsumerKt.class"];}
			, v=>{v.composer.sources.strict=v.composer.sources.weak;}
			, v=>{v.composer.observations.relocated.weak.component=v.composer.phpSha256;}
			, v=>{delete v.composer.observations.installed.strict;}
		]){const bad=structuredClone(local);mutate(bad);assert.throws(()=>check(bad));}
	}
});
