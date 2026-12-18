/** @file A file installation or separately requested runtime is not evidence of resolving the component by name. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkNamedNullInstall,namedNullWheelReport} from "../scripts/lib/successor-scripting-null-install.mjs";
import {successorScriptingNullPositions} from "../scripts/lib/successor-scripting-null-positions.mjs";
import {checkScriptingNullInputs,checkScriptingNullBuildRoots} from "../scripts/lib/repaired-scripting-null-inputs.mjs";
import {checkFreshScriptingNull} from "../scripts/lib/repaired-scripting-null-installs.mjs";

test("reopened HostNull uploads establish thirty positions, without substituting sibling installers",()=>{
	const path="docs/evidence/successor-c601940/scripting-host-null-hosted.json";let bytes;
	try
	{bytes=readFileSync(new URL("../"+path,import.meta.url));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;bytes=execFileSync("git",["show","HEAD:"+path]);}
	assert.equal(sha256(bytes),"1240934f7863deb905896dc0122e15720db7180f71d1cb73a2dbde991a7b9476");
	const r=JSON.parse(bytes),keys=successorScriptingNullPositions(r);
	assert.throws(()=>successorScriptingNullPositions(r,true));
	const row=r.rows[0],fresh={python: row.runs.python,ruby: [row.runs.ruby],perl: row.runs.perl.map(v=>({row: v,proof: row.resolver.reports[v.resolution],tools: row.resolver.tools}))};
	// Use the hosted observations as a validator fixture only, never as an independent receipt.
	checkFreshScriptingNull(row,fresh);
	for(const change of [
		v=>{v.python.reverse();}
		, v=>{v.ruby[0].relocated.api="outside/gem";}
		, v=>{v.perl.pop();}
		, v=>{v.perl[1].row.mode=v.perl[0].row.mode;}
		, v=>{v.perl[0].proof.requested=["LeanBridge::Runtime"];}
	]) {const bad=structuredClone(fresh);change(bad);assert.throws(()=>checkFreshScriptingNull(row,bad));}
	const trees=Object.fromEntries(r.rows.map(row=>[row.route,row.builds[0].tree])),{inputs,reviewSha}=r.rows[0];
	checkScriptingNullInputs(inputs,trees,reviewSha);assert.throws(()=>checkScriptingNullInputs(inputs,{...trees,ordinary: trees.reviewed},reviewSha));
	for(const k of Object.keys(inputs))assert.throws(()=>checkScriptingNullInputs({...inputs,[k]: "0".repeat(64)},trees,reviewSha));
	for(const host of ["python","ruby","perl"])assert.equal(keys.filter(k=>k.startsWith(host+"/host-null/")).length,10);
	for(const alter of [
		row=>{row.runs.python[1].resolution=row.runs.python[0].resolution;}
		, row=>{row.runs.ruby.resolution=r.rows[0].runs.ruby.resolution;}
		, row=>{row.runs.perl[0].resolution=r.rows[0].runs.perl[0].resolution;}
		, row=>{row.resolver.packages.find(p=>p.role==="component").requires=[];}
		, row=>{row.resolver.tools.pop();}
	]) {
		const bad=structuredClone(r),row=bad.rows[1];alter(row);
		const {route,inputs,reviewSha,builds,runs,tools}=row;
		row.comparison=sha256(canonicalJson({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,route,inputs,reviewSha,builds,runs,tools}));
		assert.throws(()=>successorScriptingNullPositions(bad));
	}
});

test("the four scripting builds must use separate real paths and cannot reuse a cache",()=>{
	const root=(route,pass)=>({pass,author: sha256(route+pass+"src"),release: sha256(route+pass+"out"),cache: {policy: "off",directory: null}});
	const roots=Object.fromEntries(["ordinary","reviewed"].map(route=>[route,["first","second"].map(pass=>root(route,pass))]));
	checkScriptingNullBuildRoots(roots);
	for(const change of [
		r=>{r.reviewed[1].author=r.ordinary[0].release;}
		, r=>{r.ordinary[1].cache.directory="/shared";}
		, r=>{r.ordinary.pop();}
	]) {const bad=structuredClone(roots);change(bad);assert.throws(()=>checkScriptingNullBuildRoots(bad));}
});

test("pip selects one exact non-yanked wheel by requirement from the closed feed",()=>{
	const file="host_null_demo_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl",path="/feed/"+file,digest="a".repeat(64);
	const item={requested: true,is_direct: false,is_yanked: false,metadata: {name: "host-null-demo-api",version: "1.0.0"},download_info: {url: "file://"+path,archive_info: {hashes: {sha256: digest}}}};
	const r={version: "1",pip_version: "24.0",install: [item]};
	const proof=namedNullWheelReport(r,path,digest);checkNamedNullInstall("python",proof,digest);
	assert.ok(!JSON.stringify(proof).includes("/feed/"));
	for(const change of [v=>{v.install[0].is_direct=true;},v=>{v.install[0].requested=false;},v=>{v.install[0].is_yanked=true;},v=>{v.install.push(item);},v=>{v.install[0].download_info.url="file:///another/"+file;},v=>{v.install[0].metadata.requires_dist=["unrelated"];}])
	{const bad=structuredClone(r);change(bad);assert.throws(()=>namedNullWheelReport(bad,path,digest));}
	assert.throws(()=>checkNamedNullInstall("python",{...proof,requested: [file]},digest));
	assert.throws(()=>checkNamedNullInstall("python",proof,"b".repeat(64)));
});
test("RubyGems must install one named native gem and its expected specification",()=>{
	const full="host-null-demo-api-1.0.0-x86_64-linux",digest="b".repeat(64);
	const r={requested: ["host-null-demo-api=1.0.0"],file: full+".gem",selected: "host-null-demo-api",version: "1.0.0",archive: digest,manager: "gem",toolVersion: "3.5.0",stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]};
	checkNamedNullInstall("ruby",r,digest);
	for(const bad of [{...r,requested: [r.file]},{...r,specs: [...r.specs,"other.gemspec"]},{...r,stdout: ""},{...r,file: "other.gem"}])
		assert.throws(()=>checkNamedNullInstall("ruby",bad,digest));
});
