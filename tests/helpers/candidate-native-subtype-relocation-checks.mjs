/** @file Regression controls for historical and stock native subtype deployments. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {checkNativeSubtypeExecutions} from "../../scripts/lib/candidate-native-callback-subtype.mjs";
import {checkStockSubtype,subtypeProviders} from "../../scripts/lib/successor-native-subtype.mjs";
import {checkBuildMarker,checkSecondReceipt} from "../../scripts/lib/successor-subtype-upload.mjs";
import {installedArtifactName} from "../../scripts/lib/candidate-installed-origin.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {sha256} from "../../src/capsule/node.mjs";
test("C and C++ need a moved executable resolving its own adapter and runtime",()=>{
	for(const [h,n,lib] of [["c",16,"libcallbacksubtypes_gmp.so"],["cpp",13,"libcallbacksubtypes.so"]])
{
		const value={profile: h,runpath: "$ORIGIN/lib",compilerFreeExecution: true,runs: [false,true].map(relocated=>({relocated,stdout: "callback-subtype-native-ok:"+n+"\n",libraries: [lib,"libleanshared.so"]}))};
		checkNativeSubtypeExecutions(value,h,n,lib);
		for(const edit of [v=>v.runs.pop(),v=>v.runs[1].relocated=false,v=>v.runs[0].libraries.pop(),v=>v.runs[1].libraries.shift(),v=>v.runs[1].stdout="ok\n",v=>v.profile="java",v=>v.runpath="/tmp/original/lib"])
{
			const v=structuredClone(value);edit(v);assert.throws(()=>checkNativeSubtypeExecutions(v,h,n,lib));
}
}
});

test("progress requires both installed subtype clients and their real providers with the old SDK restored",()=>{
	const profile="c",component="libcomponent_0123456789abcdef.so",hash=sha256("test");
	const names=["libcallbacksubtypes.so","libcallbacksubtypes_gmp.so",component,"libgmp.so.10","liblean_bridge_native.so","libleanshared.so"];
	const manifest={files: Object.fromEntries(names.map(name=>["lib/"+name,{sha256: sha256(name)}]))};
	const selected=subtypeProviders(profile,manifest,component);
	assert.throws(()=>subtypeProviders(profile,{files: {}},component));
	const row={profile,receipt: hash,archive: {sha256: hash},manifest: hash,caller: hash,binding: hash,checks: 16,stdout: sha256("callback-subtype-native-ok:16\n")};
	const at=sdk=>({
		status: "passed",exit: 0,checks: 16,stdout: row.stdout,selected
		, providers: Object.fromEntries(names.map(n=>[n,sdk+"/lib/"+n]))
		, search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]
	});
	const clients=sdk=>({pkg: at(sdk),config: at(sdk)});
	const t={
		receipt: hash,caller: hash,binding: hash,archive: hash,manifest: hash
		, unchangedExecutables: true,buildTree: at("installed sdk")
		, installed: clients("installed sdk"),relocated: clients("moved sdk")
		, reoccupied: clients("moved sdk"),binaries: {config: hash,pkg: hash}
	};
	checkStockSubtype(t,row,selected);
	for(const breakIt of [
		v=>{delete v.reoccupied;}
		, v=>{v.reoccupied.config.providers["libgmp.so.10"]="installed sdk/lib/libgmp.so.10";}
		, v=>{v.installed.pkg.search=[{tag: "RUNPATH",paths: ["/old/sdk/lib"]}];}
		, v=>{v.relocated.config.checks=15;}
		, v=>{v.binaries.pkg=null;}
	]){
		const broken=structuredClone(t);breakIt(broken);assert.throws(()=>checkStockSubtype(broken,row,selected));
	}
});

test("a cached or duplicate build cannot replace an independent package set",()=>{
	const receipt=sha256("receipt"),marker={output: sha256("output"),project: sha256("project"),policy: "off",receipt};
	const roots=new Set();checkBuildMarker(marker,structuredClone(marker),receipt,roots);
	assert.throws(()=>checkBuildMarker(marker,marker,receipt,roots));
	for(const field of ["project","output"])assert.throws(()=>checkBuildMarker({...marker,[field]: null},marker,receipt,new Set()));
	const cached={...marker,policy: "read"};assert.throws(()=>checkBuildMarker(cached,cached,receipt,new Set()));
	assert.throws(()=>checkBuildMarker(marker,marker,sha256("another receipt"),new Set()));
	const pin={verifier: "test-verifier"},stem="native-callback-subtype-control";
	assert.equal(installedArtifactName(pin,stem),"candidate-"+stem+"-"+corpusCandidate+"-test-verifier");
	assert.equal(installedArtifactName({...pin,artifactPrefix: "",artifactProduct: "test-product"},stem),stem+"-test-product-test-verifier");
});

test("the small second upload must exactly match the independently verified first receipt and checksum",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-subtype-receipts-"));t.after(()=>rm(root,{recursive: true}));
	const first=join(root,"first"),second=join(root,"second"),name="package-set-receipt.json",bytes="{}\n",hash=sha256(bytes);
	for(const dir of [first,second])
{
		await mkdir(dir);await writeFile(join(dir,name),bytes);await writeFile(join(dir,name+".sha256"),hash+"\n");
}
	await checkSecondReceipt(first,second,hash);
	await assert.rejects(checkSecondReceipt(first,second,sha256("another receipt")));
	await writeFile(join(second,name+".sha256"),"stale");await assert.rejects(checkSecondReceipt(first,second,hash));
	await writeFile(join(second,name+".sha256"),hash+"\n");await writeFile(join(second,"unclaimed"),"extra");
	await assert.rejects(checkSecondReceipt(first,second,hash));
});
