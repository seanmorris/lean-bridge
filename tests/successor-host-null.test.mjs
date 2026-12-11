/** @file Negative controls for the stock nullable deployment verdict; no matrix credit from synthetic cases. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {pathToFileURL} from "node:url";
import {observeOracleBuilds} from "../scripts/lib/candidate-oracle-handoff.mjs";
import {systemsHostNull,systemsPositions} from "../scripts/lib/candidate-systems-null-packages.mjs";
import {nullableStockPositions} from "../scripts/lib/successor-host-null.mjs";

test("cache bypass reaches only builds from the selected original nullable helper",async t=>{
	const root=await mkdtemp(join(tmpdir(),"nullable-observer-"));t.after(()=>rm(root,{recursive: true,force: true}));
	await mkdir(join(root,"src/build"),{recursive: true});await mkdir(join(root,"tests/helpers"),{recursive: true});
	await writeFile(join(root,"src/build/canonical-build.mjs"),"export const buildCanonicalProject=o=>o;");
	for(const file of ["host-null-systems-installed","unrelated"])
		await writeFile(join(root,"tests/helpers/"+file+".mjs"),'import {buildCanonicalProject as build} from "../../src/build/canonical-build.mjs";export const run=()=>build({cache:{policy:"use",directory:"somewhere"}});');
	const seen=[],stop=observeOracleBuilds(root,(built,opts)=>seen.push([built.cache,opts.cache]),true,"host-null-systems-installed.mjs");
	try
	{
		const load=f=>import(pathToFileURL(join(root,"tests/helpers/"+f+".mjs")).href);
		assert.deepEqual(await (await load("host-null-systems-installed")).run(),{cache: {policy: "off",directory: null}});
		assert.deepEqual((await load("unrelated")).run(),{cache: {policy: "use",directory: "somewhere"}});
		assert.deepEqual(seen,[[{policy: "off",directory: null},{policy: "use",directory: "somewhere"}]]);
	}
	finally
	{stop();}
});

test("only unaided calls, authentic providers and a standalone Rust executable qualify",()=>{
	const h="1".repeat(64),route="ordinary",sources={},packages={},direct={},results={};
	const facts={tree: h,model: h,semantic: h,binding: h,receipt: h};
	for(const [p,{ext,checks}] of Object.entries(systemsHostNull))
	{
		const libraries={"lib/libdemo.so": h},pkg={libraries,positions: systemsPositions,archive: h,inner: h,fileSet: h,api: h};
		const run={code: 0,stdout: "host-null-"+p+":"+checks+"\n",stderr: ""};
		sources["tests/fixtures/host-null-consumers/"+p+"."+ext]=h;packages[p]=pkg;
		const observed={exit: 0,checks,executable: h,selected: libraries,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}],providers: {"lib/libdemo.so": "deployed/host-null-demo-1.0.0-"+p+"/lib/libdemo.so"}};
		const stock=p==="rust"?{standalone: true,embedded: libraries}:{relocated: structuredClone(observed),reoccupied: structuredClone(observed)};
		direct[p]={caller: h,archive: h,first: checks,receiptSha256: h,packageFileSetSha256: h,unaided: run,assisted: run,executable: h,stock};
		if(p!=="rust")for(const mode of p==="wit-wasi"?["pkg-config"]:["config","pkg-config"])
			results[p+"/"+mode]={sameInstalledBinary: true,firstFailure: null,archive: h,caller: h,built: observed,installed: observed,relocated: observed};
	}
	const row={route,facts,packages,sources,local: {direct,cmake: {status: "passed",receipt: h,results}}},old={route,facts,packages,sources};
	assert.equal(nullableStockPositions(row,old).length,20);
	for(const change of [
		r=>{r.local.direct.c.unaided={code: 127};}
		, r=>{r.local.direct.cpp.stock.reoccupied.providers["lib/libdemo.so"]="staging/old/lib/libdemo.so";}
		, r=>{r.local.direct.rust.stock.standalone=false;}
		, r=>{delete r.local.cmake.results["wit-wasi/pkg-config"];}
	]) {
		const broken=structuredClone(row);change(broken);assert.throws(()=>nullableStockPositions(broken,old));
	}
});
