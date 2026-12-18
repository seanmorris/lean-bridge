/** @file Bind portable owned fields to the original compiler identity. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {verifyOwnedFieldBinding,verifyOwnedFieldPayload} from "../../scripts/lib/candidate-portable-owned-field-archive.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {ownedCheckedRecordLanguageSelection as select} from "./owned-checked-record-language-fixture.mjs";
import {fieldHosts,fieldRoutes,portableOwnedCaller,portableOwnedFieldSites,portableOwnedTrees,checkPortableOwnedObservation,ownedFieldDigest as hash} from "../../scripts/lib/candidate-portable-owned-fields.mjs";
import {portableOwnedFieldKeys} from "../../scripts/lib/candidate-portable-owned-field-cells.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
const get=p=>readFileSync(new URL("../../"+p,import.meta.url));
test("field replay hashes the owned v4 binding and checks all three copies of the compiler identity",()=>{
	for(const route of fieldRoutes)
{
		const ir=select(route,fieldHosts).reviewedIr;
		const binding=sha256(canonicalizeJsonValue(ir)),pin={bindingIrSha256: binding};
		assert.equal(verifyOwnedFieldBinding(ir,pin,pin,pin),binding);
		for(const i of [0,1,2])
{
			const pins=[pin,pin,pin];pins[i]={bindingIrSha256: hash("different binding")};
			assert.throws(()=>verifyOwnedFieldBinding(ir,...pins));
}
		for(const bad of [{...ir,schemaVersion: 3},{...ir,aggregatePolicy: null}])
			assert.throws(()=>verifyOwnedFieldBinding(bad,pin,pin,pin));
}
});
test("two complete field trials plan ten distinct cells; a receipt mismatch or missing relocation plans none",()=>{
	// Synthetic archive identities exercise selection only. This data never enters the candidate ledger.
	const candidate=corpusCandidate,verifier="c0ddd0d59afd8877a95768588cdcd1bba6131799";
	const inputs={entry: sha256(get("tests/owned-checked-record-language-packaging.test.mjs")),source: sha256(get("tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean")),routes: {}};
	const cases={},packages={};
	for(const route of fieldRoutes)
{
		const {reviewedIr,resultOnly}=select(route,fieldHosts),tree=portableOwnedTrees[route],binding=hash(route),hosts={},packs={};
		const callers=Object.fromEntries(fieldHosts.map(h=>[h,portableOwnedCaller(get,h,!resultOnly)]));
		inputs.routes[route]={tree,review: hash(reviewedIr),sites: portableOwnedFieldSites(reviewedIr,!resultOnly),callers};
		for(const h of fieldHosts)
{
			const n=h==="rust"?(resultOnly?3:218):(resultOnly?5:219),archive=hash([route,h]),model=hash(["model",route]),runtime=hash(h);
			hosts[h]={archive,model,runtime,source: callers[h].sha256,checks: n,relocated: n};
			packs[h]={archive,model,runtime,binding,sourceTree: tree,inner: hash(1),files: hash(2),contract: hash(3),publicFiles: hash(4),libraries: hash(5),...(h==="rust"?{lock: hash(6)}:{})};
}
		cases[route]={receipt: hash([route]),tree,binding,hosts};packages[route]=packs;
}
	const trials=["first","second"].map((pass,i)=>({pass,python: ["3.11.18","3.12.16"][i],tap: hash(["tap",i]),report: hash(["report",i]),cases: structuredClone(cases)}));
	const uploads=Object.fromEntries(["control",...fieldRoutes].map((k,i)=>[k,{upload: i+1,bytes: 100,digest: "sha256:"+hash(k)}]));
	const r={
		schemaVersion: 1
		, scope: "installed-portable-owned-fields"
		, candidate
		, verifier
		, inputs
		, trials
		, packages
		, comparison: hash({schemaVersion: 1,candidate,verifier,inputs,trials})
		, log: hash(7)
		, hosted: {run: 48341166603,job: 148435700315,attempt: 1,uploads}};
	const result=portableOwnedFieldKeys(r);assert.equal(result.length,10);assert.ok(!result.some(x=>x.startsWith("python/subtype")));
	for(const mutate of [
		s=>{s.trials[1].cases["ordinary-full"].hosts.ruby.relocated=0;}
		, s=>{s.packages["ordinary-full"].rust.model=hash("unrelated");}

		, s=>{delete s.packages["ordinary-result-only"].python;}
		, s=>{s.inputs.routes["ordinary-full"].sites.pop();}
		, s=>{s.comparison=s.log;}]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>portableOwnedFieldKeys(bad));
		}
});
test("a moved loader or swapped public field declaration cannot match the shipped adapter",()=>{
	const module="lean_owned_checked_records";
	for(const [host,entry,prefix] of [["python",module+"/__init__.py",module+"/"],["ruby","lib/owned.rb","lib/owned/"],["rust","src/lib.rs",""]])
{
		const gen={packageDir: module,requirePath: "owned",files: {[entry]: "public API","binding-manifest.json": "checked field"}};
		const manifest=(host==="python"?module+"/lean_bridge/":"")+"binding-manifest.json",lib=prefix+"native/linux-x64/libfield.so";
		const contents=new Map([[entry,"public API"],[manifest,"checked field"],[lib,"native"]]),libraries={"libfield.so": sha256("native")};
		verifyOwnedFieldPayload(contents,host,gen,libraries);
		for(const key of [entry,manifest,lib])
{
			const moved=new Map(contents);moved.set("elsewhere/"+key,moved.get(key));moved.delete(key);
			assert.throws(()=>verifyOwnedFieldPayload(moved,host,gen,libraries));
			const changed=new Map(contents);changed.set(key,"wrong");assert.throws(()=>verifyOwnedFieldPayload(changed,host,gen,libraries));
}
}
});
test("Ticket identity and the positive weight are field contracts on each full author route",()=>{
	for(const route of fieldRoutes)
{
		const {reviewedIr: ir,resultOnly}=select(route,fieldHosts);
		assert.deepEqual(portableOwnedFieldSites(ir,!resultOnly).map(s=>[s.record,s.field,s.shape]),[["Claim","holder","resource"],...resultOnly?[]:[["Grant","weight","subtype"]]]);
		for(const host of fieldHosts)assert.match(portableOwnedCaller(get,host,!resultOnly).sha256,/^[a-f0-9]{64}$/u);
		ir.types.find(t=>t.name==="Claim").fields[0].type={kind: "primitive",name: "nat"};
		assert.throws(()=>portableOwnedFieldSites(ir,!resultOnly));
}
});
test("a Nat field without the checked constructor, or an unrelated caller, cannot stand in for Grant.weight",()=>{
	const {reviewedIr: ir}=select("ordinary-full",fieldHosts);
	const site=ir.declarations.find(d=>d.name==="echoGrant").source.extensions["lean-lang.org/refinements"];
	site.parameters[0].fields.find(f=>f.name==="weight").refinement=null;assert.throws(()=>portableOwnedFieldSites(ir,true));
	assert.throws(()=>portableOwnedCaller(p=>Buffer.concat([get(p),Buffer.from("# other")]),"ruby",true));
});
test("first-run success is insufficient without relocation, archive identity and offline Python resolution",()=>{
	const name="lean_owned_checked_records.whl",sha="a".repeat(64),runtime="b".repeat(64),binding="c".repeat(64);
	const r={observations: {python: {
		checks: 219
		, relocatedChecks: 219
		, consumerSha256: portableOwnedCaller(get,"python",true).sha256
		, installation: {resolvedOffline: true,python: "3.12.16",requires: ['typing_extensions (<5,>=4.6); python_version < "3.12"'],dependency: null}}}
		, versions: {python: "Python 3.12.16"}
		, reassembled: {python: {archive: name,sha256: sha}}
		, bindingIrSha256: binding
		, packageSetReceipt: {packages: [{target: "pypi",runtimeIdentity: runtime,artifacts: [{path: "archives/"+name,sha256: sha}]}]}
		, componentReceipts: {python: {runtimeIdentity: runtime,bindingIrSha256: binding,modelSha256: sha}}};
	assert.equal(checkPortableOwnedObservation(r,"python",true,"3.12.16").checks,219);
	for(const mutate of [
		x=>{x.observations.python.relocatedChecks=0;}
		, x=>{x.reassembled.python.sha256=runtime;}

		, x=>{x.observations.python.installation.resolvedOffline=false;}
		, x=>{x.componentReceipts.python.runtimeIdentity=sha;}]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>checkPortableOwnedObservation(bad,"python",true,"3.12.16"));
		}
});
