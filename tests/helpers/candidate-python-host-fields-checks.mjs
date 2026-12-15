/** @file Authenticate the Python wheel pair and its binding before running the field client. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {createDeterministicZip} from "../../src/release/deterministic-zip.mjs";
import {writeWheelRecord} from "../../src/release/wheel-record.mjs";
import {writePackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {ownedAggregateReviewedIr} from "./owned-aggregate-fixture.mjs";
import {saveLakeFile} from "./lake-workspace.mjs";
import {inspectPythonHostWheels} from "../../scripts/lib/candidate-python-immediate-archive.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkPythonHostFieldSites,checkPythonHostFieldTrial,pythonHostFieldAuthor,pythonHostFieldInputs,pythonHostFieldOutput} from "../../scripts/lib/candidate-python-host-fields.mjs";
const get=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
test("open a complete runtime and component wheel pair, authenticate its version-4 IR, then reject a mismatched component",async t=>{
	const root=await mkdtemp(join(tmpdir(),"rack-wheel-regression-"));t.after(()=>rm(root,{recursive: true,force: true}));
	const ir=ownedAggregateReviewedIr(),api=canonicalJson(ir),identity="a".repeat(64),tree="b".repeat(64);
	const runtimeVersion="1+"+identity+"."+"c".repeat(64);
	const profile={id: "native-python-host-v1",bindingIrSha256: hostPublicHash(ir),runtimeIdentity: identity};
	const evidence=canonicalJson({sourceTreeSha256: tree,reviewedSourceSha256: sha256(api)}),packages=[];
	for(const [name,role,tag] of [["lean-bridge-host-runtime","runtime","py3-none-linux_x86_64"],["lean-meter","component","cp311-cp311-linux_x86_64"]])
{
		const mod=name.replaceAll("-","_"),main=role==="component",version=main?"2.0.1":runtimeVersion,staging=join(root,role),dist=mod+"-"+version+".dist-info";
		await saveLakeFile(staging,dist+"/METADATA","Name: "+name+"\nVersion: "+version+"\n"+(main?"Requires-Dist: lean-bridge-host-runtime (=="+runtimeVersion+")\n":""));
		await saveLakeFile(staging,dist+"/WHEEL","Wheel-Version: 1.0\nTag: "+tag+"\n");
		if(main)
{
			const binary="_native.so",bytes=Buffer.from("inert verifier fixture; never executed");
			await saveLakeFile(staging,mod+"/"+binary,bytes);await saveLakeFile(staging,mod+"/binding-ir.json",api);await saveLakeFile(staging,mod+"/elaboration.json",evidence);
			await saveLakeFile(staging,mod+"/host-component.json",canonicalJson({tag,bindingIrSha256: profile.bindingIrSha256,runtimePackageVersion: runtimeVersion,runtimeIdentity: identity,binary,binarySha256: sha256(bytes)}));
}
		await writeWheelRecord(staging,dist);const bytes=await createDeterministicZip({directory: staging,sourceDateEpoch: 315532800}),path="archives/"+mod+"-"+version+"-"+tag+".whl";
		await saveLakeFile(root,path,bytes);packages.push({
			target: "pypi"
			, ecosystem: "pypi"
			, name
			, version
			, profile: profile.id
			, role
			, runtimeIdentity: identity
			, runtimeDelivery: main?"dependency":"provided"
			, requires: main?[{ecosystem: "pypi",name: "lean-bridge-host-runtime",version: runtimeVersion}]:[]
			, artifacts: [{path,bytes: bytes.length,sha256: sha256(bytes)}]});
}
	await saveLakeFile(root,"binding-ir.json",api);await saveLakeFile(root,"host-export-evidence.json",evidence);
	await writePackageSetReceipt({root,component: {id: "meter@2.0.1",name: "meter",version: "2.0.1"},source: {treeSha256: tree},profiles: [profile],packages});
	const policy={profile: profile.id,name: "lean-meter",version: "2.0.1",checkSites: x=>{assert.deepEqual(x,ir);return x.schemaVersion;}};
	const {fact}=await inspectPythonHostWheels(root,"reviewed","311",policy);assert.equal(fact.sites,4);assert.deepEqual(Object.keys(fact.packs),["runtime","component"]);
	await assert.rejects(inspectPythonHostWheels(root,"reviewed","311",{...policy,name: "lean-other"}),{code: "ERR_ASSERTION"});
});
test("Rack needs two real application objects, the copied offset and a leased return",()=>{
	const named=id=>({kind: "named",id}),box=named("host:meter.Box"),rack=named("lean:Workshop.Rack");
	const fn=(n,p,r)=>({id: "lean:Workshop."+n,parameters: [{type: p,ownership: "borrow"}],result: {type: r,ownership: "lease"}});
	const ir={schemaVersion: 4
	, types: [{id: box.id,kind: "resource",representation: "identity",host: {targets: ["python"]}}
		, {id: rack.id,kind: "record",representation: "owned",fields: [["primary",box],["offset",{kind: "primitive",name: "uint32"}],["backup",box]].map(([name,type])=>({name,type}))}]
		, declarations: [fn("reorder",rack,rack),fn("shared",box,rack),fn("selectPrimary",rack,box)]};
	assert.deepEqual(checkPythonHostFieldSites(ir).fields,["primary","backup"]);
	for(const change of [
		x=>x.types[1].fields.pop()
		, x=>{x.types[1].fields[0].type=rack;}
		, x=>{x.types[0].host.targets=["ruby"];}
		, x=>{x.declarations[0].result.ownership="copy";},x=>x.declarations.shift()]){
		const b=structuredClone(ir);change(b);assert.throws(()=>checkPythonHostFieldSites(b));
		}
});
test("Rack's ordinary tree comes from its frozen source, never the previous run's receipt",async()=>{
	const inputs=pythonHostFieldInputs(get),tree=await pythonHostFieldAuthor(get,inspectLeanProject,"ordinary",null);
	assert.equal(tree,inputs.original.history.cp311.ordinary.tree);assert.equal(tree,inputs.original.history.cp312.ordinary.tree);
	const changed=f=>f.endsWith("Workshop/Internal.lean")?Buffer.concat([get(f),Buffer.from("\n")]):get(f);
	assert.notEqual(await pythonHostFieldAuthor(changed,inspectLeanProject,"ordinary",null),tree);
});
test("Rack evidence requires automatic runtime installation and the complete consumer on both paths",()=>{
	const inputs=pythonHostFieldInputs(get),route="reviewed",floor="312",version="3.12.16";
	const packs=Object.fromEntries(["runtime","component"].map((r,i)=>[r,{name: r,version: "1",artifact: {sha256: String(i).repeat(64)}}]));
	const fact={packs,receipt: "2".repeat(64),tree: inputs.original.history.cp312.reviewed.tree,review: inputs.original.reviewedInput};
	const report={route,pythonVersion: version,consumerSha256: inputs.original.clients.python.sha256,observed: pythonHostFieldOutput,packageSetSha256: fact.receipt,reviewedSourceSha256: fact.review};
	const observed={"consumer.py": pythonHostFieldOutput+"\n"},installed={
		version,cold: observed,relocated: structuredClone(observed)
		, resolved: Object.fromEntries(Object.entries(packs).map(([r,p])=>[r,{name: p.name,version: p.version,wheel: p.artifact.sha256,requested: r==="component"}]))};
	const x={fact,installed,report},check=y=>checkPythonHostFieldTrial(y,inputs,route,floor,version);assert.match(check(x),/^[0-9a-f]{64}$/u);
	for(const mutate of [v=>{v.installed.resolved.runtime.requested=true;},v=>{v.installed.relocated={};},v=>{v.report.consumerSha256="stale";},v=>{v.fact.review=null;}])
{const b=structuredClone(x);mutate(b);assert.throws(()=>check(b));}
});
