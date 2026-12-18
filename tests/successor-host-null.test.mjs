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
import {historicalSystemsNullPositions,repairedSystemsNullPositions} from "../scripts/lib/repaired-systems-null-inventory.mjs";
import {readFileSync} from "node:fs";
import {checkNamedSystemsNullRust,checkSystemsNullInputs} from "../scripts/lib/repaired-systems-null.mjs";
import {sha256} from "../src/capsule/node.mjs";

test("repaired nullable cases require both uploaded routes, clean builds and an independent install",()=>{
	const raw=name=>readFileSync(new URL("../docs/evidence/"+name+".json",import.meta.url));
	const inputs=[raw("candidate-226b7fe8/systems-host-null"),raw("successor-c601940/systems-host-null"),raw("package-repair-f3376a0/systems-null-cargo-controls")];
	const r=JSON.parse(raw("package-repair-f3376a0/systems-host-null")),check=(row,seen=new Set())=>repairedSystemsNullPositions(...inputs,row,seen);
	const ids=check(r);assert.equal(ids.length,40);assert.throws(()=>check(r,new Set([ids[0]])));
	for(const change of [
		v=>{v.provenance.job--;}
		, v=>{v.records.ordinary.upload=v.records.reviewed.upload;}
		, v=>{v.records.reviewed.builds[1].cache.root=v.records.reviewed.builds[0].cache.root;}
		, v=>{v.records.ordinary.local.cargo.observations[1].outputs.pop();}
		, v=>{const stock=v.records.reviewed.local.direct.cpp.stock;stock.reoccupied.providers={};}
	]) {const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));}
});

test("earlier nullable deployments must pass the same process checks even with intact case lists",()=>{
	const read=name=>JSON.parse(readFileSync(new URL("../docs/evidence/"+name+"/systems-host-null.json",import.meta.url)));
	const original=read("candidate-226b7fe8").report.rows,old=read("successor-c601940");
	const check=row=>historicalSystemsNullPositions(row,original);
	assert.equal(check(old).length,40);
	for(const route of ["ordinary","reviewed"])
	{
		for(const profile of Object.keys(systemsHostNull))
			for(const mode of ["unaided","assisted"])
			{
				const changed=structuredClone(old);
				changed.records[route].local.direct[profile][mode].stderr="shutdown failed\n";
				assert.throws(()=>check(changed),assert.AssertionError);
			}
		const changed=structuredClone(old);
		changed.records[route].local.cmake.results["wit-wasi/pkg-config"].relocated.search[0].paths=["/old/prefix"];
		assert.throws(()=>check(changed),assert.AssertionError);
	}
});

test("stock Cargo selects the historical crate and distinguishes null from an absent optional value",()=>{
	const raw=name=>readFileSync(new URL("../docs/evidence/"+name+".json",import.meta.url));
	const previous=raw("successor-c601940/systems-host-null"),control=raw("package-repair-f3376a0/systems-null-cargo-controls");
	assert.equal(sha256(control),"e829859e440e142cd6920c804bd20c42189b1fddfaa4d767bb551fe6b6ba38e0");
	const old=JSON.parse(previous),r=JSON.parse(control);assert.deepEqual([r.scope,r.parent,r.candidate],["historical-host-null-named-cargo",sha256(previous),old.candidate]);
	assert.deepEqual(Object.keys(r.rows).sort(),["ordinary","reviewed"]);
	for(const [route,row] of Object.entries(r.rows))
	{
		const v=old.records[route],facts={...v.packages.rust,caller: v.local.direct.rust.caller,registry: v.facts.artifacts["dependency-handoff/rust-dependencies.tar.gz"]};
		const check=item=>checkNamedSystemsNullRust(item,facts);check(row);
		for(const change of [v=>{v.observations[1].outputs.pop();},v=>{v.resolution.requested=[];},v=>{v.archive=r.rows[route==="ordinary"?"reviewed":"ordinary"].archive;}])
		{const bad=structuredClone(row);change(bad);assert.throws(()=>check(bad));}
	}
});

test("the repaired null fixture changes two installer helpers, not its Lean author or four public callers",()=>{
	const base=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/systems-host-null.json",import.meta.url))).report.rows[0].sources;
	const installer="tests/helpers/copied-fixture-install.mjs",gate="tests/helpers/host-null-systems-installed.mjs";
	const earlier={...base,[installer]: "625e746164ec27fab4cf42b95e82967a9fafabdc9623a3be30b28e540fcca83c"};
	const repair={...earlier,[installer]: "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707",[gate]: "7eb5e33d6f27cd39c63a3494658f97b4c766bacb72d34086105d13241b536a8b"};
	checkSystemsNullInputs(earlier,true);checkSystemsNullInputs(repair);assert.throws(()=>checkSystemsNullInputs(earlier));
	for(const path of Object.keys(repair))assert.throws(()=>checkSystemsNullInputs({...repair,[path]: "0".repeat(64)}));
});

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
