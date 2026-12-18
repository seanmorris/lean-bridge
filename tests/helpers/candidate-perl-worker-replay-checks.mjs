/** @file Reject failed and unpinned producers in Perl worker comparisons. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkWorkerPerlAuthor} from "../../scripts/lib/candidate-perl-worker-author.mjs";
import {perlWorkerSites} from "../../scripts/lib/candidate-perl-worker-contract.mjs";
import {checkPerlWorkerReport,checkWorkerTraceFiles,perlWorkerLane} from "../../scripts/lib/candidate-perl-worker-replay.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const root=process.env.LEAN_BRIDGE_PERL_WORKER_HANDOFF,cwd=process.env.LEAN_BRIDGE_PERL_WORKER_INPUT;
test("neither the failed Perl verifier nor an unpinned candidate can supply the comparison",()=>{
	for(const [candidate,verifier] of [[corpusCandidate,"b1489b208a685fa4e497bc43c951888e0e873413"],[corpusCandidate,"21946e96299fbb936cfd3c2d1aef469f5dd40d0f"],["0".repeat(40),perlWorkerLane.verifier]])
{
		assert.throws(()=>checkPerlWorkerReport({schemaVersion: 1,candidate,verifier,inputs: {}},{},[]),{code: "ERR_ASSERTION"});
}
	const files={},row={files: sha256(canonicalJson(files)),evidence: {}};
	assert.throws(()=>checkWorkerTraceFiles(row,{Runtime: {},Workshop: {}},files,{}),{code: "ERR_ASSERTION"});
	assert.throws(()=>checkWorkerTraceFiles(row,{Runtime: {},Workshop: {},Peer: {}},{extra: {}},{}),{code: "ERR_ASSERTION"});
});
test("reconstruct the primary, peer and reviewed Perl project trees from frozen Git, not the package claim",{skip: !root||!cwd},async()=>{
	const get=p=>execFileSync("git",["show",corpusCandidate+":"+p],{cwd}),{inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
	for(const route of ["ordinary","peer","reviewed"])
{
		const ir=await readFile(join(root,route,"binding-ir.json")),e=JSON.parse(await readFile(join(root,route,"host-export-evidence.json")));
		assert.equal(await checkWorkerPerlAuthor(route,ir,e,get,inspectLeanProject),e.sourceTreeSha256);
		await assert.rejects(checkWorkerPerlAuthor(route,ir,{...e,configurationSha256: "0".repeat(64)},get,inspectLeanProject),{code: "ERR_ASSERTION"});
		const peer=route==="peer",ns=peer?"PeerJobs":"Jobs",model=JSON.parse(ir);assert.equal(Object.keys(perlWorkerSites(model,e,peer)).length,6);
		for(const mutate of [
			m=>{m.declarations.find(d=>d.source.declaration===ns+".relay").result.ownership="copy";}
			, m=>{m.types.find(t=>t.kind==="callback"&&t.id.startsWith("bridge:Retained_host3_Box_to_host3_Box")).callable.parameters[0].type={kind: "primitive",name: "nat"};}
			, m=>{m.declarations.find(d=>d.source.declaration===ns+".boxes").source.extensions["lean-bridge.dev/pull-protocol"].close=ns+".next";}
		]){
			const copy=structuredClone(model);mutate(copy);assert.throws(()=>perlWorkerSites(copy,e,peer),{code: "ERR_ASSERTION"});
		}
}
});
