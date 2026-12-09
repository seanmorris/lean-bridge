import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {verifyOwnedFieldPayload} from "../../scripts/lib/candidate-portable-owned-field-archive.mjs";
import {ownedCheckedRecordLanguageSelection as select} from "./owned-checked-record-language-fixture.mjs";
import {fieldHosts,fieldRoutes,portableOwnedCaller,portableOwnedFieldSites,checkPortableOwnedObservation} from "../../scripts/lib/candidate-portable-owned-fields.mjs";
const get=p=>readFileSync(new URL("../../"+p,import.meta.url));
test("a moved loader or swapped public field declaration cannot match the shipped adapter",()=>{
	const module="lean_owned_checked_records";
	for(const [host,entry,prefix] of [["python",module+"/__init__.py",module+"/"],["ruby","lib/owned.rb","lib/owned/"],["rust","src/lib.rs",""]]){
		const gen={packageDir:module,requirePath:"owned",files:{[entry]:"public API","binding-manifest.json":"checked field"}};
		const manifest=(host==="python"?module+"/lean_bridge/":"")+"binding-manifest.json",lib=prefix+"native/linux-x64/libfield.so";
		const contents=new Map([[entry,"public API"],[manifest,"checked field"],[lib,"native"]]),libraries={"libfield.so":sha256("native")};
		verifyOwnedFieldPayload(contents,host,gen,libraries);
		for(const key of [entry,manifest,lib]){
			const moved=new Map(contents);moved.set("elsewhere/"+key,moved.get(key));moved.delete(key);
			assert.throws(()=>verifyOwnedFieldPayload(moved,host,gen,libraries));
			const changed=new Map(contents);changed.set(key,"wrong");assert.throws(()=>verifyOwnedFieldPayload(changed,host,gen,libraries));
		}
	}
});
test("Ticket identity and the positive weight are field contracts on each full author route",()=>{
	for(const route of fieldRoutes){
		const {reviewedIr:ir,resultOnly}=select(route,fieldHosts);
		assert.deepEqual(portableOwnedFieldSites(ir,!resultOnly).map(s=>[s.record,s.field,s.shape]),[["Claim","holder","resource"],...resultOnly?[]:[["Grant","weight","subtype"]]]);
		for(const host of fieldHosts)assert.match(portableOwnedCaller(get,host,!resultOnly).sha256,/^[a-f0-9]{64}$/u);
		ir.types.find(t=>t.name==="Claim").fields[0].type={kind:"primitive",name:"nat"};
		assert.throws(()=>portableOwnedFieldSites(ir,!resultOnly));
	}
});
test("a Nat field without the checked constructor, or an unrelated caller, cannot stand in for Grant.weight",()=>{
	const {reviewedIr:ir}=select("ordinary-full",fieldHosts);
	const site=ir.declarations.find(d=>d.name==="echoGrant").source.extensions["lean-lang.org/refinements"];
	site.parameters[0].fields.find(f=>f.name==="weight").refinement=null;assert.throws(()=>portableOwnedFieldSites(ir,true));
	assert.throws(()=>portableOwnedCaller(p=>Buffer.concat([get(p),Buffer.from("# other")]),"ruby",true));
});
test("first-run success is insufficient without relocation, archive identity and offline Python resolution",()=>{
	const name="lean_owned_checked_records.whl",sha="a".repeat(64),runtime="b".repeat(64),binding="c".repeat(64);
	const r={observations:{python:{checks:219,relocatedChecks:219,consumerSha256:portableOwnedCaller(get,"python",true).sha256,
		installation:{resolvedOffline:true,python:"3.12.16",requires:['typing_extensions (<5,>=4.6); python_version < "3.12"'],dependency:null}}},
		versions:{python:"Python 3.12.16"},reassembled:{python:{archive:name,sha256:sha}},bindingIrSha256:binding,
		packageSetReceipt:{packages:[{target:"pypi",runtimeIdentity:runtime,artifacts:[{path:"archives/"+name,sha256:sha}]}]},
		componentReceipts:{python:{runtimeIdentity:runtime,bindingIrSha256:binding,modelSha256:sha}}};
	assert.equal(checkPortableOwnedObservation(r,"python",true,"3.12.16").checks,219);
	for(const mutate of [x=>{x.observations.python.relocatedChecks=0;},x=>{x.reassembled.python.sha256=runtime;},
		x=>{x.observations.python.installation.resolvedOffline=false;},x=>{x.componentReceipts.python.runtimeIdentity=sha;}]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>checkPortableOwnedObservation(bad,"python",true,"3.12.16"));
	}
});
