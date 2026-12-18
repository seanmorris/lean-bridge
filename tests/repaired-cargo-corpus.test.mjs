/** @file Check exact compiler refusals and stock Cargo clients independently of release qualification. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {cargoCorpusInputs,cargoNegativeSources,compareCargoInstalls} from "../scripts/lib/repaired-cargo-corpus.mjs";
import {repairedCargoLane,repairedNugetLane,systemCorpusClaims,systemLanes} from "../scripts/lib/successor-system-corpus.mjs";
import {verifiedRepairedCargoCases} from "../scripts/lib/repaired-system-receipts.mjs";

const path="docs/evidence/successor-c601940/cargo-corpus-hosted.json",raw=readFileSync(new URL("../"+path,import.meta.url));
assert.equal(sha256(raw),"41a824ab63f9a6b2f1665efabb54b7d438d29a458577b21332a9449c48ecdd6e");const old=JSON.parse(raw);
const file=path=>execFileSync("git",["show",old.product+":"+path],{cwd: new URL("../",import.meta.url),encoding: "utf8"});
test("all six real registry installs verify 220 Rust positions and compare each original archive",()=>{
	const v=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/cargo-corpus-hosted.json",import.meta.url)),r=JSON.parse(v);
	const ids=verifiedRepairedCargoCases(v,raw);assert.equal(ids.length,220);assert.ok(ids.every(id=>id.startsWith("rust/")));assert.deepEqual(ids,r.positions);
	assert.equal(r.earlierDeliveries.rows.length,6);assert.ok(r.earlierDeliveries.rows.every(d=>d.earlierArchive===d.repairedArchive&&!d.changed.length));
	assert.throws(()=>verifiedRepairedCargoCases(raw,v));assert.throws(()=>verifiedRepairedCargoCases(v,v));
	const lane=repairedCargoLane(r.hosted.run,r.hosted.job);
	for(const change of [x=>{delete x.named.callables["reviewed-ir"];},x=>{x.installs.compounds["ordinary-source"].rejected.pop();},x=>{x.installs["structured-callables"]["reviewed-ir"].resolution.requested=[];}])
	{const bad=structuredClone(r);change(bad);assert.throws(()=>systemCorpusClaims("rust",bad,lane));}
});
for(const [suite,stem] of [["callables","callable"],["compounds","compound"],["structured-callables","structured-callable"]])
	test(suite+" replays the original Rust caller and all its rejected programs, not just diagnostic codes",()=>{
		const rows=old.results[suite],{source,example}=cargoCorpusInputs(suite,file),helper=file("tests/helpers/rust-"+stem+"-install.mjs");
		for(const row of rows)
		{
			assert.equal(sha256(source),row.facts.caller);
			if(suite==="structured-callables")assert.equal(sha256(example),row.facts.documentedSourceSha256);
			const neg=cargoNegativeSources(suite,helper,row.facts.rejected);
			assert.equal(neg.length,suite==="callables"?8:11);
			const bad=structuredClone(row.facts.rejected);bad[0].sourceSha256=bad[1].sourceSha256;
			assert.throws(()=>cargoNegativeSources(suite,helper,bad));
			assert.throws(()=>cargoNegativeSources(suite,helper,row.facts.rejected.slice(1)));
			assert.throws(()=>cargoNegativeSources(suite,helper.replace("const negatives = [","const negatives = [\ninvalid"),row.facts.rejected));
		}
	});

test("a repaired Cargo receipt cannot use a historical job or a different package manager",()=>{
	const lane=repairedCargoLane(48968399790,150613361850),nuget=repairedNugetLane(48966660540,150607863939);
	assert.equal(lane.tag,"repaired-rust-corpus");
	for(const other of [systemLanes.rust,nuget])assert.throws(()=>repairedCargoLane(other.run,other.job));
	assert.throws(()=>repairedNugetLane(lane.run,lane.job));
});

test("named Cargo traces agree on package resolution, rejected callers and source-free execution",()=>{
	const suite="structured-callables",row=old.results[suite][0],archive=row.archive.sha256;
	const selected={"structured-api-1.0.0": archive,"num-bigint-0.4.6": sha256("num-bigint"),"sha2-0.10.9": sha256("sha2")};
	const trace={
		archive
		, inner: row.inner
		, registry: row.vendor
		, source: row.facts.caller
		, bounds: row.facts.documentedSourceSha256
		, lock: sha256("lock")
		, manifest: sha256("manifest")
		, executables: {consumer: sha256("consumer"),bounds: sha256("bounds")}
		, resolution: {source: "registry+https://github.com/rust-lang/crates.io-index",requested: ["structured-api=1.0.0"],selected}
		, rejected: row.facts.rejected,sourceRemoved: true
		, observations: [false,true].map(relocated=>({relocated,outputs: ["structured-rust-ok:"+row.facts.checks+"\n",""]}))
	};
	const local=structuredClone(trace);local.executables.consumer=sha256("independently linked consumer");
	compareCargoInstalls(suite,row,trace,local);
	for(const change of [
		v=>{v.source=sha256("other client");}
		, v=>{v.resolution.requested.push("incidental=1");}
		, v=>{v.resolution.selected["structured-api-1.0.0"]=sha256("other release");}
		, v=>{delete v.resolution.selected["sha2-0.10.9"];}
		, v=>{v.resolution.source="path";}
		, v=>{v.rejected.pop();}
		, v=>{v.rejected[0].diagnostics++;}
		, v=>{v.sourceRemoved=false;}
		, v=>{v.observations[1].relocated=false;}
		, v=>{v.observations[0].outputs[0]="";}
		, v=>{delete v.executables.bounds;}
	]){
		const bad=structuredClone(trace);change(bad);
		assert.throws(()=>compareCargoInstalls(suite,row,bad,bad));
	}
	const differentLock=structuredClone(local);differentLock.lock=sha256("other lock");
	assert.throws(()=>compareCargoInstalls(suite,row,trace,differentLock));
});
