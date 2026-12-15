/** @file Validate installed direct Subtype clients on the repaired release. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalDirectSubtype} from "../scripts/lib/repaired-direct-subtype-inputs.mjs";
import {checkStockSubtypeRelease,checkStockSubtypeApp,installedDirectSubtype,stockSubtypeControlPin,stockDirectSubtypePositions} from "../scripts/lib/repaired-direct-subtype-installs.mjs";
const bytes=()=>readFile(new URL("../docs/evidence/package-repair-f3376a0/direct-subtype-install-control.json",import.meta.url));
test("the repaired release verifies eight distinct public Subtype arguments, with no historical or duplicate credit",async()=>{
	const get=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url)),ids=await installedDirectSubtype(get,new Set());
	assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(r=>["dotnet","ruby","rust","php-native"].map(h=>h+"/subtype/"+r+"/parameter")));
	await assert.rejects(installedDirectSubtype(get,new Set([ids[7]])),/already credited/u);
	const h=await originalDirectSubtype(),old=await bytes(),raw=await get("direct-subtype-installs.json");
	for(const corrupt of [
		r=>r.apps.dotnet.rows[0].app.applications[1].host="f".repeat(64)
		, r=>r.apps.ruby.rows[1].app.witness.runs[1].pop()
		, r=>r.apps.rust.rows[0].archive.sha256="f".repeat(64)
		, r=>delete r.apps["php-native"].rows[1].app.applications[0].resolved["brick/math"]
	]){
		const r=JSON.parse(raw);corrupt(r);assert.throws(()=>stockDirectSubtypePositions(h,old,r,new Set()));
	}
});
test("stock Subtype control installs all four public components on both routes without granting repaired credit",async()=>{
	const h=await originalDirectSubtype(),b=await bytes(),r=JSON.parse(b);assert.equal(sha256(b),stockSubtypeControlPin);
	checkStockSubtypeRelease(h,r);
	assert.throws(()=>stockDirectSubtypePositions(h,b,r,new Set()));
	for(const profile of Object.keys(r.apps))
{const less=structuredClone(r);delete less.apps[profile];assert.throws(()=>checkStockSubtypeRelease(h,less));}
});
const edits={
	dotnet: [a=>a.applications[0].sdk.rollForward="latestMajor",a=>a.applications[1].relocated=a.applications[0].relocated,a=>a.applications[0].resolved.feed="other"]
	, "php-native": [a=>delete a.applications[0].resolved["brick/math"],a=>delete a.applications[1].observations.relocated.weak]
	, ruby: [a=>a.witness.resolution.specs=[],a=>a.witness.rubyGemsLibyaml="abc",a=>a.witness.runs[1].pop()]
	, rust: [a=>a.witness.sourceRemoved=false,a=>a.witness.resolution.selected={},a=>a.witness.observations[1].outputs.pop()]
};
for(const [profile,mutations] of Object.entries(edits))test(profile+" stock Subtype control rejects changed resolution or lost boundary results",async()=>{
	const h=await originalDirectSubtype(),{apps,stage}=JSON.parse(await bytes());
	for(const edit of mutations)
{
		const app=structuredClone(apps[profile]);edit(app.rows[1].app);
		assert.throws(()=>checkStockSubtypeApp(h,stage,profile,app));
}
});
