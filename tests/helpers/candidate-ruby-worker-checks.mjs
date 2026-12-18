/** @file Cross-wiring a Ruby peer, a route, a caller or an installed result must fail verification. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkRubyWorkerSources,checkRubyWorkerTap,checkRubyWorkerObservations} from "../../scripts/lib/candidate-ruby-worker-evidence.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addRubyWorkerCells} from "../../scripts/lib/candidate-ruby-worker-cells.mjs";
import {rubyWorkerClientResult} from "../../scripts/lib/candidate-ruby-worker-client.mjs";

const read=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
const identity="Ruby worker: export argument/result, callback argument/distinct result, peer mutation, invalid reply, zero host roots";
const positions=["parameter","result","callback-parameter","callback-result"];
test("the two candidate gem pairs cannot qualify a synchronous iterator, object field, or cross-wired client",()=>{
	const load=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const ledger=JSON.parse(load("ledger")),raw=load("ruby-workers"),exact=new Map();
	assert.equal(addRubyWorkerCells(exact,ledger,load),20);
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		assert.ok(exact.has("ruby/task/"+path+"/signature"));assert.ok(exact.has("ruby/host-object/"+path+"/callback-result"));
		assert.ok(!exact.has("ruby/host-object/"+path+"/field"));assert.ok(!exact.has("ruby/iterator/"+path+"/signature"));
	}
	for(const change of [
		r=>{r.publicCalls.ordinary.archives=r.publicCalls.reviewed.archives;}
		, r=>{r.publicCalls.reviewed.result.mapped=[0,-1];}
		, r=>{r.evidence.observations.reviewed.positions.observations=[];}
		, r=>{r.evidence.passes[1]=r.evidence.passes[0];}
		, r=>{r.hosted.uploads.peer=r.hosted.uploads.ordinary;}
		, r=>{r.witness.ordinary.protocols.reverse();}
		, r=>{r.evidence.inputs["tests/fixtures/ruby-host-workers/Workers.lean"]="different";}
	]) {
		const r=JSON.parse(raw);change(r);
		const b=Buffer.from(canonicalJson(r)),pin={...ledger.rubyWorkers,receipt: sha256(b),uploads: r.hosted.uploads};
		const empty=new Map();assert.throws(()=>addRubyWorkerCells(empty,{...ledger,rubyWorkers: pin},()=>b));assert.equal(empty.size,0);
	}
	assert.throws(()=>rubyWorkerClientResult(Buffer.from("pass\n")));
});
test("Ruby worker callers and authors are pinned independently of the checked-out verifier",async()=>{
	const known=await checkRubyWorkerSources(read);assert.equal(Object.keys(known).length,14);
	await assert.rejects(checkRubyWorkerSources(p=>p.endsWith("identity-positions.rb")?Buffer.from("puts 'pass'"):read(p)));
});
test("two gem roles, each concrete position, the invalid reply, and both error policies are required",async()=>{
	const sources=await checkRubyWorkerSources(read);
	const ref=(s,i)=>({name: s,version: "1.0.0",source: "tree"+i,receiptSha256: "receipt"+i,runtime: "runtime",publicIr: "public"+i,bindingIr: "inner"+i,archive: {sha256: "gem"+i}});
	const primary=ref("workshop",1),peer=ref("workshop-peer",2),releases={ordinary: primary,reviewed: ref("workshop",3),peer};
	const route="ordinary",obs={route,primary,peer,fixtureSha256: sources["tests/fixtures/ruby-host-workers/identity-positions.rb"],positions,observations: [identity]};
	const policy=["forward catch","forward propagate","reverse catch","reverse propagate"].map(s=>
		"Ruby worker: "+s+", sole owner 23->42 then collected, nested fatal, dispatch 1/1, live=0");
	const pair=[primary,peer].map(r=>({name: r.name,receipt: r.receiptSha256,archive: r.archive.sha256,runtime: r.runtime,bindingIr: r.bindingIr,source: r.source,reviewed: null}));
	const errors={route,clientSha256: sources["tests/fixtures/ruby-host-workers/error-policy.rb"],policy,releases: pair};
	const check=(p,e)=>checkRubyWorkerObservations(route,releases,p,e,sources);
	check(obs,errors);
	for(const mutate of [
		(p,e)=>{e.releases[1].archive=primary.archive.sha256;}
		, p=>{p.primary=releases.reviewed;}
		, p=>{p.fixtureSha256=sources["tests/fixtures/ruby-host-workers/Workers.lean"];}
		, p=>{p.positions[3]="field";}
		, p=>{p.observations[0]=identity.replace("invalid reply, ","");}
		, (_p,e)=>{e.policy[3]=e.policy[0];}
	]) {
		const [p,e]=structuredClone([obs,errors]);mutate(p,e);assert.throws(()=>check(p,e));
	}
	const title="ok 1 - original Ruby gems preserve distinct application objects in four positions";
	const markers=["ordinary","reviewed"].map(s=>"# "+s+": "+releases[s].receiptSha256+"; "+identity);
	const footer=["1..1","# tests 1","# pass 1","# fail 0","# cancelled 0","# skipped 0","# todo 0"];
	const tap=["TAP version 13",title,...markers,...footer].join("\n");
	checkRubyWorkerTap(tap,"positions",releases);
	for(const bad of [
		tap.replace("reviewed:","ordinary:")
		, tap.replace("# skipped 0","# skipped 1")
		, tap.replace("ok 1 - original","not ok 1 - original")
		, tap.replace("invalid reply","ok")
		, "unrelated preamble\n"+tap])
		assert.throws(()=>checkRubyWorkerTap(bad,"positions",releases));
});
