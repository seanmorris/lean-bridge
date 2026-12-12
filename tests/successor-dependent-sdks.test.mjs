/** @file Declared dependent bounds only qualify through the original caller and complete two-build loader observations. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkLiveDeployment,liveCallers} from "../scripts/lib/successor-dependent-sdks.mjs";

for(const [profile,caller] of Object.entries(liveCallers))test(profile+" dependent SDK rejects a substituted second executable or an old library provider",()=>{
	const libs=["libcomponent_01234567890123456789.so","libdependentfin.so","liblean_bridge_native.so","libleanshared.so",...profile==="c"?["libgmp.so.10","libdependentfin_gmp.so"]:profile==="wit-wasi"?["libwasmtime.so","libdependentfin_wasmtime.so"]:[]];
	const providers=Object.fromEntries(libs.map(n=>[n,sha256(n)])),binary=sha256("app"),stdout=sha256("dependent-fin-ok:2036\n");
	const stage=root=>({binary,stdout,providers: Object.fromEntries(libs.map(n=>[n,{sha256: providers[n],file: root+"/dependentfin-1.0.0-"+profile+"/lib/"+n}]))});
	const observation={installed: stage(profile),moved: stage(profile+"-relocated"),reoccupied: stage(profile+"-relocated")};
	const row={profile,caller,checks: 2036,providers,deployments: [observation,structuredClone(observation)]};checkLiveDeployment(row);
	for(const change of [r=>{r.deployments.pop();},r=>{r.deployments[1].moved.binary=sha256("other");},r=>{r.checks=1;},r=>{r.caller=sha256("other");},r=>{for(const d of r.deployments)d.reoccupied=d.installed;},r=>{delete r.providers[libs.at(-1)];}])
	{const r=structuredClone(row);change(r);assert.throws(()=>checkLiveDeployment(r));}
});
