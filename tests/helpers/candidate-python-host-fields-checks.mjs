import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkPythonHostFieldSites,checkPythonHostFieldTrial,pythonHostFieldAuthor,pythonHostFieldInputs,pythonHostFieldOutput} from "../../scripts/lib/candidate-python-host-fields.mjs";
const get=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
test("Rack needs two real application objects, the copied offset and a leased return",()=>{
	const named=id=>({kind:"named",id}),box=named("host:meter.Box"),rack=named("lean:Workshop.Rack");
	const fn=(n,p,r)=>({id:"lean:Workshop."+n,parameters:[{type:p,ownership:"borrow"}],result:{type:r,ownership:"lease"}});
	const ir={schemaVersion:4,types:[{id:box.id,kind:"resource",representation:"identity",host:{targets:["python"]}},
		{id:rack.id,kind:"record",representation:"owned",fields:[["primary",box],["offset",{kind:"primitive",name:"uint32"}],["backup",box]].map(([name,type])=>({name,type}))}],
		declarations:[fn("reorder",rack,rack),fn("shared",box,rack),fn("selectPrimary",rack,box)]};
	assert.deepEqual(checkPythonHostFieldSites(ir).fields,["primary","backup"]);
	for(const change of [x=>x.types[1].fields.pop(),x=>{x.types[1].fields[0].type=rack;},x=>{x.types[0].host.targets=["ruby"];},
		x=>{x.declarations[0].result.ownership="copy";},x=>x.declarations.shift()]){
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
	const packs=Object.fromEntries(["runtime","component"].map((r,i)=>[r,{name:r,version:"1",artifact:{sha256:String(i).repeat(64)}}]));
	const fact={packs,receipt:"2".repeat(64),tree:inputs.original.history.cp312.reviewed.tree,review:inputs.original.reviewedInput};
	const report={route,pythonVersion:version,consumerSha256:inputs.original.clients.python.sha256,observed:pythonHostFieldOutput,packageSetSha256:fact.receipt,reviewedSourceSha256:fact.review};
	const observed={"consumer.py":pythonHostFieldOutput+"\n"},installed={version,cold:observed,relocated:structuredClone(observed),
		resolved:Object.fromEntries(Object.entries(packs).map(([r,p])=>[r,{name:p.name,version:p.version,wheel:p.artifact.sha256,requested:r==="component"}]))};
	const x={fact,installed,report},check=y=>checkPythonHostFieldTrial(y,inputs,route,floor,version);assert.match(check(x),/^[0-9a-f]{64}$/u);
	for(const mutate of [v=>{v.installed.resolved.runtime.requested=true;},v=>{v.installed.relocated={};},v=>{v.report.consumerSha256="stale";},v=>{v.fact.review=null;}]){const b=structuredClone(x);mutate(b);assert.throws(()=>check(b));}
});
