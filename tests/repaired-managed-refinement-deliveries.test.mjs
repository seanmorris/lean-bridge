/** @file Real package-manager controls are useful for testing; they must not masquerade as repaired counterparty results. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {managedCallbackParents,checkManagedRefinementInstalls,compareManagedRefinementDeliveries,managedRefinementReceiptCases} from "../scripts/lib/repaired-managed-refinement-deliveries.mjs";
import {managedCheckedKeys} from "../scripts/lib/candidate-managed-checked-cells.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
test("actual bounded callback inputs and fields do not imply a host-supplied bounded reply",()=>{
	const previous=read("candidate-226b7fe8/managed-callback-fin.json"),raw=read("package-repair-f3376a0/managed-callback-fin.json"),r=JSON.parse(raw);
	const ids=managedRefinementReceiptCases("fin",previous,raw);assert.equal(ids.length,16);
	for(const id of ids)assert.match(id,/^(dotnet|java|kotlin|php-native)\/fin\/(ordinary-source|reviewed-ir)\/(callback-parameter|field)$/u);
	assert.equal(r.deliveries.length,6);assert.ok(r.deliveries.every(d=>!d.changed.length));
	const altered=structuredClone(r);altered.local.reviewed.nuget.first="wrong\n";assert.throws(()=>compareManagedRefinementDeliveries("fin",previous,altered));
	assert.throws(()=>managedRefinementReceiptCases("subtype",previous,raw));
});
test("actual downstream Subtype results establish three directions per author and host",()=>{
	const earlier=read("candidate-226b7fe8/managed-callback-subtype.json"),raw=read("package-repair-f3376a0/managed-callback-subtype.json"),r=JSON.parse(raw);
	const ids=managedRefinementReceiptCases("subtype",earlier,raw);assert.equal(ids.length,24);
	for(const id of ids)assert.match(id,/^(dotnet|java|kotlin|php-native)\/subtype\/(ordinary-source|reviewed-ir)\/(result|callback-result|callback-parameter)$/u);
	assert.ok(r.deliveries.every(v=>v.changed.length===0));assert.throws(()=>managedRefinementReceiptCases("subtype",earlier,earlier));
	for(const alter of [
		x=>{x.local.ordinary.maven=x.local.reviewed.maven;}
		, x=>{x.contract.exportResult.position="parameter";}
		, x=>{x.hosted.job++;}
		, x=>{x.reports.first.reports[0].sourceFreeExecution=false;}
		, x=>{x.local.reviewed.composer.observations.relocated.strict.stdout="";}
	]){const bad=structuredClone(r);alter(bad);assert.throws(()=>compareManagedRefinementDeliveries("subtype",earlier,bad));}
});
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
