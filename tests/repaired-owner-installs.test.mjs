/** @file Exercise the receipt validator with genuine C11 and C++20 ownership clients and broken copies. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {historicalOwnerInstalls} from "../scripts/lib/repaired-owner-inventory.mjs";
import {checkOwnerInstalls} from "../scripts/lib/repaired-owner-installs.mjs";
import {verifiedOwnershipPositions} from "../scripts/lib/successor-owned-native.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
test("original ownership clients require all eight SDKs, both linkers, unchanged moved binaries and exercised C++ sanitizers",async()=>{
	const previous=await raw("successor-c601940/native-ownership-hosted"),buf=await raw("package-repair-f3376a0/native-ownership-install-controls");
	const old=historicalOwnerInstalls(previous,buf),entries=JSON.parse(buf).independent;
	assert.throws(()=>verifiedOwnershipPositions(old,true));
	for(const edit of [
		v=>{v.pop();}
		, v=>{v[0].trial.caller=v[1].trial.caller;}
		, v=>{v[0].trial.reoccupied.pkg.providers["libleanshared.so"]="installed sdk/lib/libleanshared.so";}
		, v=>{delete v[1].trial.sanitized;}
		, v=>{v[1].trial.sanitized.relocated.binary=v[1].trial.binaries.pkg;}
		, v=>{v[1].trial.sanitized.reoccupied.call.stdout=v[3].trial.installed.pkg.stdout;}
		, v=>{v[0].deployment=v[2].deployment;}
	])
	{
		const bad=structuredClone(entries);edit(bad);assert.throws(()=>checkOwnerInstalls(old,bad));
	}
});
