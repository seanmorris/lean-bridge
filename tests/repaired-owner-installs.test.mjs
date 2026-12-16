/** @file Exercise the receipt validator with genuine C11 and C++20 ownership clients and broken copies. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {historicalOwnerInstalls,repairedOwnerPositions} from "../scripts/lib/repaired-owner-inventory.mjs";
import {checkOwnerInstalls} from "../scripts/lib/repaired-owner-installs.mjs";
import {verifiedOwnershipPositions} from "../scripts/lib/successor-owned-native.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
test("repaired ownership qualifies only its 28 distinct cases from the new build and fresh installed runs",async()=>{
	const [old,controls,buf]=await Promise.all(["successor-c601940/native-ownership-hosted","package-repair-f3376a0/native-ownership-install-controls","package-repair-f3376a0/native-ownership"].map(raw));
	const r=JSON.parse(buf),check=(v,existing=new Set())=>repairedOwnerPositions(old,controls,v,existing);
	const {positions,deliveries}=check(r);assert.equal(positions.length,28);assert.equal(deliveries.length,8);
	assert.ok(deliveries.every(p=>p.earlier===p.repaired&&!p.runtimeChanged));assert.throws(()=>check(r,new Set([positions[0]])));
	for(const edit of [v=>{v.hosted.upload=JSON.parse(old).hosted.upload;},v=>{v.independent[0].trial=v.independent[4].trial;},v=>{v.builds.second=v.builds.first;}])
	{
		const bad=structuredClone(r);edit(bad);assert.throws(()=>check(bad));
	}
});
test("original ownership clients require all eight SDKs, both linkers, unchanged moved binaries and exercised C++ sanitizers",async()=>{
	const previous=await raw("successor-c601940/native-ownership-hosted"),buf=await raw("package-repair-f3376a0/native-ownership-install-controls");
	const old=historicalOwnerInstalls(previous,buf),entries=JSON.parse(buf).independent;
	assert.throws(()=>verifiedOwnershipPositions(old,true));
	for(const edit of [
		v=>{v.pop();}
		, v=>{v[0].trial.caller=v[1].trial.caller;}
		, v=>{v[0].trial.reoccupied.pkg.providers["libleanshared.so"]="installed sdk/lib/libleanshared.so";}
		, v=>{delete v[1].trial.sanitized;}
		, v=>{v[1].trial.sanitized.installed.baseline+="late warning\n";}
		, v=>{v[1].trial.sanitized.relocated.baseline=v[1].trial.sanitized.installed.baseline;}
		, v=>{v[5].trial.sanitized.reoccupied.baseline=v[5].trial.sanitized.reoccupied.baseline.replace("128 byte","256 byte");}
		, v=>{v[1].trial.sanitized.relocated.binary=v[1].trial.binaries.pkg;}
		, v=>{v[1].trial.sanitized.reoccupied.call.stdout=v[3].trial.installed.pkg.stdout;}
		, v=>{v[0].deployment=v[2].deployment;}
	]) {
		const bad=structuredClone(entries);edit(bad);assert.throws(()=>checkOwnerInstalls(old,bad));
	}
});
