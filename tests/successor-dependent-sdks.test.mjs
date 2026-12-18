/** @file Declared dependent bounds only qualify through the original caller and complete two-build loader observations. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkLiveDeployment,liveCallers,liveSdkTrees} from "../scripts/lib/successor-dependent-sdks.mjs";
import {liveSdkPositions} from "../scripts/lib/successor-dependent-sdk-replay.mjs";

const deployment=(profile,caller)=>{
	const libs=["libcomponent_01234567890123456789.so","libdependentfin.so","liblean_bridge_native.so","libleanshared.so",...profile==="c"?["libgmp.so.10","libdependentfin_gmp.so"]:profile==="wit-wasi"?["libwasmtime.so","libdependentfin_wasmtime.so"]:[]];
	const providers=Object.fromEntries(libs.map(n=>[n,sha256(n)])),binary=sha256("app"),stdout=sha256("dependent-fin-ok:2036\n");
	const stage=root=>({binary,stdout,providers: Object.fromEntries(libs.map(n=>[n,{sha256: providers[n],file: root+"/dependentfin-1.0.0-"+profile+"/lib/"+n}]))});
	const observation={installed: stage(profile),moved: stage(profile+"-relocated"),reoccupied: stage(profile+"-relocated")};
	return {profile,caller,checks: 2036,providers,deployments: [observation,structuredClone(observation)]};
};
for(const [profile,caller] of Object.entries(liveCallers))test(profile+" dependent SDK rejects a substituted second executable or an old library provider",()=>{
	const row=deployment(profile,caller);checkLiveDeployment(row);
	for(const stage of Object.values(row.deployments[1]))stage.binary=sha256("independently compiled downstream application");
	checkLiveDeployment(row);
	for(const change of [r=>{r.deployments.pop();},r=>{r.deployments[1].moved.binary=sha256("other");},r=>{r.checks=1;},r=>{r.caller=sha256("other");},r=>{for(const d of r.deployments)d.reoccupied=d.installed;},r=>{delete r.providers["libdependentfin.so"]; }])
	{const r=structuredClone(row);change(r);assert.throws(()=>checkLiveDeployment(r));}
});

test("only the six direct dependent signatures qualify; root reuse, duplicate hosts and omitted forms are rejected",()=>{
	const rows=Object.entries(liveSdkTrees).flatMap(([route,tree])=>Object.entries(liveCallers).map(([profile,caller])=>({
		...deployment(profile,caller),route,tree
		, roots: [0,1].map(i=>({author: sha256(route+i+"author"),consumer: sha256(route+i+"consumer")}))
		, archive: {path: "archives/dependentfin-1.0.0-"+profile+".tar.gz",bytes: 12,sha256: sha256(profile+route)}
		, ...Object.fromEntries(["binding","model","receipt","report","manifest","runtime"].map(k=>[k,sha256(route+k)]))
	})));
	assert.deepEqual(liveSdkPositions(rows),Object.keys(liveCallers).flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>[h,"dependent",r,"signature"].join("/"))));
	for(const change of [r=>r.pop(),r=>{r[0]=r[1];},r=>{for(const a of r)a.roots[1]=a.roots[0];},r=>{r[0].binding=sha256("other");}])
	{const r=structuredClone(rows);change(r);assert.throws(()=>liveSdkPositions(r));}
});
