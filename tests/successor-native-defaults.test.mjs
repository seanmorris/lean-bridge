/** @file Default-argument installation needs the intended SDK, not identical bytes at the old prefix. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkDefaultsMove,defaultsProfiles} from "../scripts/lib/successor-native-defaults.mjs";

test("optional-argument evidence binds every host-specific provider, unchanged app and original runtime output",()=>{
	assert.throws(()=>defaultsProfiles("javascript"));
	for(const profile of [...defaultsProfiles("native"),...defaultsProfiles("wit")])
	{
		const wit=profile==="wit-wasi",stem=(wit?"optionalparameters":"defaults")+"-1.0.0-"+profile,binary=sha256("unchanged app");
		const libs=["libcomponent_01234567890123456789.so","libdefaults.so","liblean_bridge_native.so","libleanshared.so",...(wit?["libdefaults_wasmtime.so","libwasmtime.so"]:profile==="c"?["libdefaults_gmp.so","libgmp.so.10"]:[])];
		const providers=Object.fromEntries(libs.map(n=>[n,sha256(n)])),stdout=sha256("optional-parameter-"+profile+":"+(profile==="c"?22:21)+"\n");
		const stage=prefix=>({binary,stdout,providers: Object.fromEntries(libs.map(n=>[n,{file: prefix+"/"+stem+"/lib/"+n,sha256: providers[n]}]))});
		const row={profile,stem,binary,providers,deployment: {installed: stage(profile),moved: stage(profile+"-relocated"),reoccupied: stage(profile+"-relocated")}};
		checkDefaultsMove(row);
		for(const mutate of [r=>{r.deployment.reoccupied=r.deployment.installed;},r=>{r.deployment.moved.binary=sha256("relinked");},r=>{delete r.providers[libs.at(-1)];},r=>{r.deployment.installed.stdout=sha256("ok");}])
		{const bad=structuredClone(row);mutate(bad);assert.throws(()=>checkDefaultsMove(bad));}
	}
});
