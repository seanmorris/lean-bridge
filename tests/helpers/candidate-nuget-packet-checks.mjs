/** @file Negative controls for CLR packet evidence; with a frozen checkout also stage both original tests. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
import {cVariantReviewedIr} from "./c-variant-fixture.mjs";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {clrPacketMembers,clrPacketLaunches,nugetPacketPins} from "../../scripts/lib/candidate-nuget-packet-fields.mjs";
import {clrPacketOriginals,clrPacketVerifier,replayClrPacketControls} from "../../scripts/lib/candidate-nuget-packet-replay.mjs";

import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
import {checkColdPacketPass} from "../../scripts/lib/repaired-clr-packet-builds.mjs";

test("cold CLR packet captures require distinct roots and the exact installed handoffs",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-clr-cold-"));t.after(()=>rm(dir,{recursive: true,force: true}));
	const rows=[],captures=[];
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const sum=k=>sha256(route+k),r={path: route,sourceTree: sum("tree"),receipt: sum("receipt"),bindingIr: sum("ir"),runtime: sum("runtime"),model: sum("model"),archive: {path: "archives/Test.nupkg",bytes: 8,sha256: sum("archive")}};
		const cfg=join(dir,route);await mkdir(cfg);await writeFile(join(cfg,"lean-bridge.exports.json"),route+"cfg");
		if(route==="reviewed-ir")await writeFile(join(cfg,"reviewed.binding-ir.json"),route+"review");
		const c={
			product: workshopPackageProduct
			, route
			, pass: "first"
			, author: sum("author")
			, output: sum("output")
			, cache: {policy: "off",directory: null}
			, targets: ["nuget"]
			, tree: r.sourceTree
			, receipt: r.receipt
			, binding: r.bindingIr
			, runtime: r.runtime
			, archives: {nuget: [r.archive]}
			, model: r.model
			, config: sum("cfg")
			, review: route==="reviewed-ir"?sum("review"):null
		};
		rows.push(r);captures.push(c);await writeFile(join(dir,route+"-build.json"),canonicalJson(c));
	}
	const roots=new Set();await checkColdPacketPass(dir,"first",rows,roots);assert.equal(roots.size,4);
	await assert.rejects(checkColdPacketPass(dir,"first",rows,roots),/reused CLR packet build directory/u);
	await assert.rejects(checkColdPacketPass(dir,"second",rows,new Set()));
	for(const mutate of [c=>{c.cache.policy="use";},c=>{c.archives.nuget[0].sha256=rows[1].archive.sha256;},c=>{c.product=corpusCandidate;},c=>{c.output=c.author;}])
	{
		const c=structuredClone(captures[0]);mutate(c);await writeFile(join(dir,c.route+"-build.json"),canonicalJson(c));
		await assert.rejects(checkColdPacketPass(dir,"first",rows,new Set()));
	}
});

for(const s of ["aliases","variants"])
{
	const alias=s==="aliases",name=alias?"alias":"variant",pins=nugetPacketPins[s],dir="../fixtures/"+name+"-consumers/";
	test(s+" CLR field claims bind reviewed types to the exact caller and negative programs",async()=>{
		const src=await readFile(new URL(dir+"dotnet.cs",import.meta.url),"utf8"),invalid=await readFile(new URL(dir+"dotnet-invalid.json",import.meta.url));
		assert.equal(sha256(src),pins[1]);assert.equal(sha256(invalid),pins[2]);assert.equal(JSON.parse(invalid).length,alias?12:8);
		const ir=(alias?nativeAliasReviewedIr:cVariantReviewedIr)(),shape=clrPacketMembers(s,ir,src);
		assert.deepEqual(shape.map(v=>[v.shape,v.member]),alias?[["alias","count"]]:[["variant","current"],["list","events"]]);
		assert.throws(()=>clrPacketMembers(s,ir,src.replaceAll(alias?"Api.ChangePacket":"Api.EchoNested","Api.Unrelated")));
		const p=ir.types.find(t=>t.name==="Packet").fields.find(f=>f.name===(alias?"count":"events"));
		p.type=alias?{kind: "primitive",name: "uint32"}:{...p.type,constructor: "array"};assert.throws(()=>clrPacketMembers(s,ir,src));
	});
	test(s+" requires two actual matching CLR launches without an SDK",()=>{
		const checks=alias?3876:209519,hash=sha256("Consumer.dll"),row={path: "ordinary-source",receiptSha256: sha256("outer"),checks,installed: {deployment: {"Consumer.dll": {sha256: hash}}}};
		const good={
			route: row.path
			, receipt: row.receiptSha256
			, sdkList: {code: 0,stdout: "",stderr: ""}
			, runtime: sha256("dotnet")
			, application: hash
			, launches: Array.from({length: 2},()=>({code: 0,stdout: name+"-dotnet-ok:"+checks+"\n",stderr: ""}))};
		clrPacketLaunches(s,row,good);
		for(const mutate of [
			v=>v.launches.pop()
			, v=>{v.launches[1].stdout="";}
			, v=>{v.launches[0].code=1;}
			, v=>{v.launches[0].stderr="unexpected";}

			, v=>{v.sdkList.stdout="8.0.424";}
			, v=>{v.application=sha256("other");}
			, v=>{v.receipt=sha256("other");}
			, v=>{v.route="reviewed-ir";}]){
			const bad=structuredClone(good);mutate(bad);assert.throws(()=>clrPacketLaunches(s,row,bad));
			}
	});
	const cwd=process.env.LEAN_BRIDGE_CLR_PACKET_INPUT;
	if(cwd)test(s+" can load the byte-identical candidate test and the observer in a fresh staging directory",async t=>{
		const repair=process.env.LEAN_BRIDGE_CLR_PACKET_REPAIR==="1",product=repair?workshopPackageProduct:corpusCandidate;
		const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);
		const scratch=await mkdtemp(join(tmpdir(),"lb-stage-clr-packets-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
		const relative="dotnet-"+s+".test.mjs",staged=await stageObservedPackageTest(cwd,relative,scratch,join(scratch,"unused-evidence"),false,"native",false,repair?"first":null);
		const files=["tests/"+relative,"tests/fixtures/"+name+"-consumers/dotnet.cs","tests/fixtures/"+name+"-consumers/dotnet-invalid.json"];
		for(const [i,path] of files.entries())
{const b=await readFile(join(cwd,path));assert.deepEqual(git("show",product+":"+path),b);assert.equal(sha256(b),pins[i]);}
		const original=await clrPacketOriginals(cwd,s,product);assert.deepEqual(files.map(p=>original[p]),pins);
		assert.deepEqual(await readFile(staged),await readFile(join(cwd,files[0])));
		// Load all imports without doing an unaccounted local SDK build.
		const env={...process.env,["LEAN_BRIDGE_DOTNET_"+name.toUpperCase()+"_TEST"]: "0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",staged],{cwd,encoding: "utf8",env});
		assert.match(tap,/# skipped 1\b/u);assert.match(tap,/# fail 0\b/u);
	});
}

test("the separate CLR control upload must match each original TAP and the candidate, verifier and both clean builds",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-clr-packet-control-"));t.after(()=>rm(root,{recursive: true,force: true}));
	const suite="aliases",rows=[{path: "ordinary-source"},{path: "reviewed-ir"}],meta={candidate: corpusCandidate,verifier: clrPacketVerifier,failures: [],results: {aliases: rows}};
	const origins={};for(const p of ["first","second"])
{
		const dir=join(root,suite,p);await mkdir(dir,{recursive: true});
		const tap="sample TAP for "+p;await writeFile(join(dir,"test.sha256"),nugetPacketPins[suite][0]+"\n");await writeFile(join(dir,"run.tap"),tap);origins[p]={tap: sha256(tap)};
}
	const save=v=>writeFile(join(root,"comparison.json"),canonicalJson(v));
	await save(meta);assert.equal(await replayClrPacketControls(root,suite,rows,origins),sha256(canonicalJson(meta)));
	for(const bad of [{...meta,candidate: clrPacketVerifier},{...meta,verifier: corpusCandidate},{...meta,failures: ["variants"]},{...meta,results: {aliases: rows.slice(0,1)}}])
{
		await save(bad);await assert.rejects(replayClrPacketControls(root,suite,rows,origins));
}
	await save(meta);await assert.rejects(replayClrPacketControls(root,suite,rows,{first: origins.second,second: origins.first}));
	await writeFile(join(root,suite,"second","test.sha256"),nugetPacketPins.variants[0]+"\n");await assert.rejects(replayClrPacketControls(root,suite,rows,origins));
});
