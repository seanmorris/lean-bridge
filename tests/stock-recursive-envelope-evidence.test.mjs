/** @file Authenticate recursive Envelope observations from installed consumers. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkEnvelopeDeployment,checkStockEnvelopeCapture,checkStockEnvelopeControls,qualifyStockEnvelope,stockEnvelopeRepairPin} from "../scripts/lib/stock-recursive-envelope-evidence.mjs";
import {repairedEnvelopeOrigin} from "../scripts/lib/stock-recursive-envelope-origin.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/recursive-envelope-stock-controls.json",import.meta.url));
const controls=JSON.parse(bytes);

test("repaired stock NuGet and native Composer qualify exactly four recursive fields after both builds and both local relocations",()=>{
	const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/recursive-envelope-stock-installs.json",import.meta.url));
	assert.equal(sha256(raw),stockEnvelopeRepairPin);const r=JSON.parse(raw);
	const ids=qualifyStockEnvelope(controls,r.records,r.origin,new Set());assert.deepEqual(ids,r.sites);assert.equal(ids.length,4);
	assert.throws(()=>qualifyStockEnvelope(controls,r.records,r.origin,new Set([ids[0]])),/already credited/);
	for(const edit of [
		v=>{v.records[0].stock.dotnet.boundary.deployment["Consumer.pdb"].bytes++;}
		, v=>{v.records[1].captures[1].author=v.records[0].captures[0].author;}

		, v=>{v.records[0].stock["php-native"].original.observations.relocated.weak.stdout="missing";}
		, v=>{v.origin.uploads["ordinary-source"]=v.origin.uploads["reviewed-ir"];}]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>qualifyStockEnvelope(controls,bad.records,bad.origin,new Set()));
		}
});

test("recursive field controls bind the stock NuGet and Composer applications to the two historical archives",()=>{
	assert.equal(sha256(bytes),"a07921272925261bdde6e7fdbb2fa537127a0057b398e3e294e0ab02ba72ff6a");
	assert.equal(bytes.toString(),canonicalJson(controls));assert.equal(controls.scope,"stock-recursive-envelope-controls");
	assert.deepEqual(checkStockEnvelopeControls(controls.records),controls.sites);
	assert.deepEqual([...controls.sites].sort(),["dotnet","php-native"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/recursive/"+r+"/field")));
});

test("cold Envelope builds must bind the exact route, configuration, runtime and two independent filesystem roots",()=>{
	const r={...controls.records[0],product: workshopPackageProduct},v=r.release;
	const c={
		product: r.product
		, route: r.route
		, pass: "first"
		, tree: v.sourceTree
		, author: "1".repeat(64)
		, output: "2".repeat(64)
		, cache: {policy: "off",directory: null}
		, targets: ["nuget","php-native"]
		, config: "f955d274d2ca51d02d31efd1a4fee73c646a03739a662d9449a048f38b585dcf"
		, binding: v.binding
		, model: v.model
		, review: null
		, runtime: r.packages.nuget.runtime
		, receipt: v.receipt
		, archives: v.archives};
	const roots=new Set();checkStockEnvelopeCapture(r,"first",c,roots);
	assert.throws(()=>checkStockEnvelopeCapture(r,"second",{...c,pass: "second"},roots));
	for(const bad of [{config: "3".repeat(64)},{cache: {policy: "use",directory: null}},{targets: ["nuget"]},{tree: controls.records[1].release.sourceTree},{output: c.author}])
{
		assert.throws(()=>checkStockEnvelopeCapture(r,"first",{...c,...bad},new Set()));
}
});
test("old applications, even complete and relocated, cannot qualify the repaired job",()=>{
	const {run,job}=repairedEnvelopeOrigin;
	const origin={
		hosted: {run,job,attempt: 1}
		, uploads: Object.fromEntries(controls.records.map(r=>[r.route,r.upload]))
		, builds: Object.fromEntries(controls.records.map(r=>[r.route,r.group.trials.map(t=>t.semantic)]))
		, log: controls.records[0].log
		, comparison: controls.records[0].comparison};
	assert.throws(()=>qualifyStockEnvelope(controls,controls.records,origin,new Set()),assert.AssertionError);
});
test("local C# application outputs may change between builds but every shipped library and the complete moved file set are fixed",()=>{
	const prior=controls.records[0].stock.dotnet.original,historical=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/recursive-envelope.json",import.meta.url)));
	const runs=historical.records["ordinary-source"].originals;
	assert.notEqual(runs.first.dotnet.observations[0].closure.deployedFilesSha256,runs.second.dotnet.observations[0].closure.deployedFilesSha256);
	const deployment={...prior.native,"LeanBridge.Recursive.dll": {bytes: 172544,sha256: prior.api}};
	for(const name of ["Consumer.deps.json","Consumer.dll","Consumer.pdb","Consumer.runtimeconfig.json"])deployment[name]={bytes: name.length,sha256: sha256(name)};
	const c={...prior,deployment,deployed: sha256(canonicalJson(deployment))};checkEnvelopeDeployment(c);
	for(const edit of [v=>{delete v.deployment["Consumer.pdb"];},v=>v.deployment["LeanBridge.Recursive.dll"].bytes++,v=>v.deployment["unshipped.so"]=v.deployment["Consumer.dll"]])
{
		const wrong=structuredClone(c);edit(wrong);wrong.deployed=sha256(canonicalJson(wrong.deployment));assert.throws(()=>checkEnvelopeDeployment(wrong));
}
});
test("an incomplete, substituted or unrelocated install is not a recursive-field control",()=>{
	for(const [reason,edit] of [
		["missing reviewed route",r=>r.pop()]
		, ["other archive",r=>r[1].upload=r[0].upload]
		, ["cross-route NuGet dependency lock",r=>r[0].stock.dotnet.original.resolved.archiveSha512=r[1].stock.dotnet.original.resolved.archiveSha512]
		, ["wrong deployed native bridge",r=>r[0].stock.dotnet.boundary.native["runtimes/linux-x64/native/librecursive.so"].bytes++]
		, ["missed .NET cycle rejection",r=>r[1].stock.dotnet.boundary.relocated="accepted"]
		, ["manual PHP runtime requirement",r=>r[0].stock["php-native"].original.direct.runtime="1.0.0"]
		, ["missing relocated strict PHP",r=>delete r[1].stock["php-native"].boundary.observations.relocated.strict]
		, ["PHP caller from another route",r=>r[0].stock["php-native"].original.sources=r[1].stock["php-native"].original.sources]
		, ["inconsistent producer outputs",r=>r[1].observed.dotnet.checks--]
	]){
		const records=structuredClone(controls.records);edit(records);
		assert.throws(()=>checkStockEnvelopeControls(records),assert.AssertionError,reason);
	}
});
