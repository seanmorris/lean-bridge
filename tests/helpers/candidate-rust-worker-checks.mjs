/** @file Rust worker preflight and content-addressed handoff negative controls. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {objectWorkerPositions} from "../../scripts/lib/candidate-object-worker-positions.mjs";
import {addRustWorkerCells} from "../../scripts/lib/candidate-rust-worker-cells.mjs";
import {rustWorkerInputs} from "../../scripts/lib/candidate-rust-worker-trials.mjs";
import {restoreTrialHandoff} from "../../scripts/lib/candidate-trial-handoff.mjs";

test("only both original Cargo installations can fill the 18 direct Rust positions",()=>{
	const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("rust-workers")),exact=new Map();
	assert.equal(addRustWorkerCells(exact,ledger,read),18);assert.deepEqual([...exact.keys()],objectWorkerPositions("rust"));
	for(const change of [
		r=>{r.passes[1]=r.passes[0];}
		, r=>{r.passes[0].terminal=r.passes[0].terminal.replace("# pass 1","# pass 0");}
		, r=>{r.passes[0].binaries.ordinary=r.passes[0].binaries.reviewed;}
		, r=>{r.semantic.observations.reviewed.components.reverse();}
		, r=>{r.semantic.observations.ordinary.relocated=r.semantic.observations.ordinary.registry;}
		, r=>{r.semantic.releases.peer.runtime.sha256=r.semantic.releases.peer.component.sha256;}
		, r=>{r.semantic.releases.ordinary.api.handoff[1]="host:meter.Box";}
		, r=>{delete r.semantic.original.ordinary.executions[0];}
	]){
		const r=structuredClone(base);change(r);const raw=Buffer.from(canonicalJson(r)),pins=structuredClone(ledger);
		pins.rustWorkers.receipt=sha256(raw);const map=new Map();assert.throws(()=>addRustWorkerCells(map,pins,()=>raw));assert.equal(map.size,0);
	}
});

test("Rust worker inputs include both actual client programs; an empty or foreign ledger cannot grant credit",async()=>{
	const read=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
	assert.equal(Object.keys(await rustWorkerInputs(read)).length,21);
	await assert.rejects(rustWorkerInputs(p=>p.endsWith("/effects.rs")?Buffer.from("other Rust client"):read(p)));
	const keys=objectWorkerPositions("rust");
	assert.equal(new Set(keys).size,18);assert.ok(keys.every(k=>k.startsWith("rust/")&&!k.endsWith("/field")&&!k.includes("/iterator/")));
	assert.throws(()=>objectWorkerPositions("cpp"));
	const map=new Map(),unread=()=>{throw Error("should not read");};
	assert.equal(addRustWorkerCells(map,{candidate: corpusCandidate},unread),0);
	assert.throws(()=>addRustWorkerCells(map,{candidate: "0".repeat(40),rustWorkers: {}},unread),{code: "ERR_ASSERTION"});
	assert.equal(map.size,0);
});

test("restored component and provider keep their original sidecar, bytes and safe archive names",async t=>{
	const root=await mkdtemp(join(tmpdir(),"trial-handoff-control-"));t.after(()=>rm(root,{recursive: true,force: true}));
	const contents=join(root,"store");await mkdir(contents);const profile="native-rust-host-v1",id=sha256("test"),runtime="lean-bridge-task-runtime";
	const pkg=(name,role)=>{
		const data=Buffer.from("inert "+name),digest=sha256(data),v=role==="runtime"?"1.0.0-r"+id:"1.0.0";
		return {target: "cargo",ecosystem: "cargo",name,version: v,profile,role,runtimeIdentity: id,runtimeDelivery: role==="runtime"?"provided":"dependency",requires: role==="runtime"?[]:[{ecosystem: "cargo",name: runtime,version: "1.0.0-r"+id}],artifacts: [{path: "archives/"+name+"-"+v+".crate",bytes: data.length,sha256: digest}]};
	};
	const receipt={schemaVersion: 1,kind: "lean-bridge-package-set-receipt",component: {id: "workshop@1.0.0",name: "workshop",version: "1.0.0"},source: {treeSha256: id},profiles: [{id: profile,bindingIrSha256: id,runtimeIdentity: id}],packages: [pkg(runtime,"runtime"),pkg("workshop","component")]};
	const raw=canonicalJson(receipt),side=sha256(raw)+"  package-set-receipt.json\n",dest=join(root,"copy");
	await writeFile(join(root,"ordinary-receipt.json"),raw);await writeFile(join(root,"ordinary-receipt.sha256"),side);
	for(const p of receipt.packages)await writeFile(join(contents,p.artifacts[0].sha256+".crate"),"inert "+p.name);
	const inv={};await restoreTrialHandoff("crate",contents,root,"ordinary",dest,inv);
	assert.equal(await readFile(join(dest,"package-set-receipt.json.sha256"),"utf8"),side);assert.equal(Object.keys(inv).length,2);
	for(const p of receipt.packages)
	{
		const a=p.artifacts[0],src=join(contents,a.sha256+".crate"),original=join(dest,a.path);
		assert.equal((await stat(src)).ino,(await stat(original)).ino);assert.equal(sha256(await readFile(original)),a.sha256);
	}
	await assert.rejects(restoreTrialHandoff("whl",contents,root,"ordinary",join(root,"wrong-format"),{}));
	await assert.rejects(restoreTrialHandoff("crate",contents,root,"../ordinary",join(root,"wrong-route"),{}));
	await writeFile(join(root,"ordinary-receipt.sha256"),"0".repeat(64)+"  package-set-receipt.json\n");
	await assert.rejects(restoreTrialHandoff("crate",contents,root,"ordinary",join(root,"wrong-digest"),{}));
});
