/** @file Negative controls for CLR packet evidence; with a frozen checkout also stage both original tests. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
import {cVariantReviewedIr} from "./c-variant-fixture.mjs";
import {stageObservedPackageTest} from "../../scripts/lib/candidate-handoff-observer.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {clrPacketMembers,clrPacketLaunches,nugetPacketPins} from "../../scripts/lib/candidate-nuget-packet-fields.mjs";

for(const s of ["aliases","variants"]){
	const alias=s==="aliases",name=alias?"alias":"variant",pins=nugetPacketPins[s],dir="../fixtures/"+name+"-consumers/";
	test(s+" CLR field claims bind reviewed types to the exact caller and negative programs",async()=>{
		const src=await readFile(new URL(dir+"dotnet.cs",import.meta.url),"utf8"),invalid=await readFile(new URL(dir+"dotnet-invalid.json",import.meta.url));
		assert.equal(sha256(src),pins[1]);assert.equal(sha256(invalid),pins[2]);assert.equal(JSON.parse(invalid).length,alias?12:8);
		const ir=(alias?nativeAliasReviewedIr:cVariantReviewedIr)(),shape=clrPacketMembers(s,ir,src);
		assert.deepEqual(shape.map(v=>[v.shape,v.member]),alias?[["alias","count"]]:[["variant","current"],["list","events"]]);
		assert.throws(()=>clrPacketMembers(s,ir,src.replaceAll(alias?"Api.ChangePacket":"Api.EchoNested","Api.Unrelated")));
		const p=ir.types.find(t=>t.name==="Packet").fields.find(f=>f.name===(alias?"count":"events"));
		p.type=alias?{kind:"primitive",name:"uint32"}:{...p.type,constructor:"array"};assert.throws(()=>clrPacketMembers(s,ir,src));
	});
	test(s+" requires two actual matching CLR launches without an SDK",()=>{
		const checks=alias?3876:209519,hash=sha256("Consumer.dll"),row={path:"ordinary-source",receiptSha256:sha256("outer"),checks,installed:{deployment:{"Consumer.dll":{sha256:hash}}}};
		const good={route:row.path,receipt:row.receiptSha256,sdkList:{code:0,stdout:"",stderr:""},runtime:sha256("dotnet"),application:hash,
			launches:Array.from({length:2},()=>({code:0,stdout:name+"-dotnet-ok:"+checks+"\n",stderr:""}))};
		clrPacketLaunches(s,row,good);
		for(const mutate of [v=>v.launches.pop(),v=>{v.launches[1].stdout="";},v=>{v.launches[0].code=1;},v=>{v.launches[0].stderr="unexpected";},
			v=>{v.sdkList.stdout="8.0.424";},v=>{v.application=sha256("other");},v=>{v.receipt=sha256("other");},v=>{v.route="reviewed-ir";}]){
			const bad=structuredClone(good);mutate(bad);assert.throws(()=>clrPacketLaunches(s,row,bad));
		}
	});
	const cwd=process.env.LEAN_BRIDGE_CLR_PACKET_INPUT;
	if(cwd)test(s+" can load the byte-identical candidate test and the observer in a fresh staging directory",async t=>{
		const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
		const scratch=await mkdtemp(join(tmpdir(),"lb-stage-clr-packets-"));t.after(()=>rm(scratch,{recursive:true,force:true}));
		const relative="dotnet-"+s+".test.mjs",staged=await stageObservedPackageTest(cwd,relative,scratch,join(scratch,"unused-evidence"));
		const files=["tests/"+relative,"tests/fixtures/"+name+"-consumers/dotnet.cs","tests/fixtures/"+name+"-consumers/dotnet-invalid.json"];
		for(const [i,path] of files.entries()){const b=await readFile(join(cwd,path));assert.deepEqual(git("show",corpusCandidate+":"+path),b);assert.equal(sha256(b),pins[i]);}
		assert.deepEqual(await readFile(staged),await readFile(join(cwd,files[0])));
		// Load all imports without doing an unaccounted local SDK build.
		const env={...process.env,["LEAN_BRIDGE_DOTNET_"+name.toUpperCase()+"_TEST"]:"0"};delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",staged],{cwd,encoding:"utf8",env});
		assert.match(tap,/# skipped 1\b/u);assert.match(tap,/# fail 0\b/u);
	});
}
