/** @file Ensure a second copy at the old prefix and sanitizer coverage cannot be hidden by successful stdout. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkOwnerMove} from "../../scripts/lib/successor-owned-native.mjs";

test("ownership acceptance rejects a stale provider, missing SDK interface, missing sanitizer, or dropped stage",()=>{
	const row={component: "libcomponent_test.so",prefix: "demo-1.0.0-cpp",sanitize: true};
	const libs=["libowned_checked_records.so",row.component,"liblean_bridge_native.so","libleanshared.so"];
	const names=["ownership-pkg","ownership-config","ownership-asan"],ids=Object.fromEntries(names.map(n=>[n,sha256(n)]));
	const files=Object.fromEntries(libs.map(n=>["lib/"+n,{sha256: sha256(n)}]));
	const stage=prefix=>Object.fromEntries(names.map(n=>[n,Object.fromEntries(libs.map(l=>[l,{file: prefix+"/lib/"+l,sha256: sha256(l)}]))]));
	const valid={manifest: {files},deployment: {binaries: ids,stages: {installed: stage(row.prefix),moved: stage("moved sdk"),reoccupied: stage("moved sdk")}}};
	checkOwnerMove(valid,row);
	for(const edit of [
		x=>{x.deployment.stages.reoccupied["ownership-pkg"][row.component].file=row.prefix+"/lib/"+row.component;}
		, x=>{delete x.deployment.stages.installed["ownership-config"];}
		, x=>{delete x.deployment.binaries["ownership-asan"];}
		, x=>{delete x.deployment.stages.reoccupied;}
		, x=>{x.manifest.files["lib/libleanshared.so"].sha256=sha256("wrong");}
	]){
		const broken=structuredClone(valid);edit(broken);assert.throws(()=>checkOwnerMove(broken,row));
	}
});
