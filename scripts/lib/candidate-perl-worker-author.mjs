/** @file Reconstruct the three Lean project trees from the candidate Git objects without invoking Lean. */
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
/**
 * Check the Perl worker declarations against the source and elaboration records.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param ir - Public binding IR for this author route.
 * @param e - Elaboration evidence from the Lean producer.
 * @param get - Read the named input from the candidate.
 * @param inspect - Inspect the recorded producer output.
 */
export async function checkWorkerPerlAuthor(route,ir,e,get,inspect)
{
	assert.ok(["ordinary","peer","reviewed"].includes(route));const root=await mkdtemp(join(tmpdir(),"lb-worker-author-"));
	try
	{
		const base=f=>get("tests/fixtures/perl-host-project/"+f),peer=route==="peer",ns=peer?"PeerJobs":"Jobs",cfg=JSON.parse(base("lean-bridge.exports.json"));
		const hosts=base("lean-bridge.hosts.json"),job=get("tests/fixtures/perl-host-workers/Jobs.lean").toString();
		const op=n=>ns+"."+n;
		cfg.modules.push(ns);cfg.taskExports=["echo","scalar","relay","recover","refuse","outcome"].map(op);
		cfg.taskIOErrors=["relay","recover"].map(op);cfg.asyncIterators=[["boxes","next","close"],["ioBoxes","ioNext","ioClose"]].map(([a,b,c])=>({open: op(a),next: op(b),close: op(c)}));
		if(peer)cfg.targets.cpan.module="LeanBridge::Peer";
		if(route==="reviewed")delete cfg.exports;else cfg.exports.push(...cfg.taskExports,...cfg.asyncIterators.map(p=>p.open));
		const lake=base("lakefile.toml").toString()+'\n[[lean_lib]]\nname = "'+ns+'"\n';
		const files={
			"Workshop.lean": base("Workshop.lean")
			, "lean-toolchain": base("lean-toolchain")
			, LICENSE: get("LICENSE")
			, "lean-bridge.hosts.json": hosts
			, "lakefile.toml": peer?lake.replace('name = "workshop"','name = "workshop-peer"'):lake
			, "lean-bridge.exports.json": canonicalJson(cfg)
			, [ns+".lean"]: peer?job.replaceAll("namespace Jobs","namespace PeerJobs").replaceAll("end Jobs","end PeerJobs").replace("Task.pure (n + 1)","Task.pure (n + 37)"):job};
		if(route==="reviewed")files["public.binding-ir.json"]=ir;
		for(const [f,b] of Object.entries(files))await writeFile(join(root,f),b,{flag: "wx"});
		const tree=(await inspect(root)).sourceTreeSha256;
		assert.deepEqual([e.sourceTreeSha256,e.configurationSha256,e.hostImportsSourceSha256,e.reviewedSourceSha256],[tree,sha256(canonicalJson(cfg)),sha256(hosts),route==="reviewed"?sha256(ir):null]);
		return tree;
	}finally
	{await rm(root,{recursive: true});}
}
