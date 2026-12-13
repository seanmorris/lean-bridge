import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockEnvelopeControls} from "../scripts/lib/stock-recursive-envelope-evidence.mjs";
const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/recursive-envelope-stock-controls.json",import.meta.url));
const controls=JSON.parse(bytes);

test("recursive field controls bind the stock NuGet and Composer applications to the two historical archives",()=>{
	assert.equal(sha256(bytes),"a07921272925261bdde6e7fdbb2fa537127a0057b398e3e294e0ab02ba72ff6a");
	assert.equal(bytes.toString(),canonicalJson(controls));assert.equal(controls.scope,"stock-recursive-envelope-controls");
	assert.deepEqual(checkStockEnvelopeControls(controls.records),controls.sites);
	assert.deepEqual([...controls.sites].sort(),["dotnet","php-native"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/recursive/"+r+"/field")));
});
test("an incomplete, substituted or unrelocated install is not a recursive-field control",()=>{
	for(const [reason,edit] of [
		["missing reviewed route",r=>r.pop()],
		["other archive",r=>r[1].upload=r[0].upload],
		["cross-route NuGet dependency lock",r=>r[0].stock.dotnet.original.resolved.archiveSha512=r[1].stock.dotnet.original.resolved.archiveSha512],
		["wrong deployed native bridge",r=>r[0].stock.dotnet.boundary.native["runtimes/linux-x64/native/librecursive.so"].bytes++],
		["missed .NET cycle rejection",r=>r[1].stock.dotnet.boundary.relocated="accepted"],
		["manual PHP runtime requirement",r=>r[0].stock["php-native"].original.direct.runtime="1.0.0"],
		["missing relocated strict PHP",r=>delete r[1].stock["php-native"].boundary.observations.relocated.strict],
		["PHP caller from another route",r=>r[0].stock["php-native"].original.sources=r[1].stock["php-native"].original.sources],
		["inconsistent producer outputs",r=>r[1].observed.dotnet.checks--]
	]){
		const records=structuredClone(controls.records);edit(records);
		assert.throws(()=>checkStockEnvelopeControls(records),assert.AssertionError,reason);
	}
});
