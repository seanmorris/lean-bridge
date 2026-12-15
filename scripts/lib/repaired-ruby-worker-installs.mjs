/** @file Validate both repaired Ruby build passes, independent named gem selection, and original installed programs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rubyWorkerClientPositions} from "./candidate-ruby-worker-cells.mjs";
import {checkRubyWorkerTap,rubyWorkerRoutes} from "./candidate-ruby-worker-evidence.mjs";
import {rubyWorkerClientResult} from "./candidate-ruby-worker-client.mjs";
import {checkRubyWorkerBuilds} from "./repaired-ruby-worker-builds.mjs";
import {repairedRubyWorkerProducer} from "./repaired-ruby-worker-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),roles=["ordinary","reviewed"];
/**
 * Pin the original four Actions uploads separately from the installed semantics they support.
 *
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedRubyWorkerInventory(raw,occupied)
{
	assert.equal(sha256(raw),"6a221174cbce455ab7d7555204e91a5fb4e5db9d2aded27c9b964b17c7b5f7d1");const r=JSON.parse(raw);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,hash(r.hosted.uploads),r.log],[49029738608,150810617460,1,"69d152a1cfe02493a20945cf21fcfd6bc17154ddc658e6e47f14478caa15180d","9c1af2b5d6d11b8c69feeb50dd8665313534715cc65d7f0db36dc070bd0c90fd"]);
	const ids=await repairedRubyWorkerPositions(r);for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
/**
 * Compare named Ruby worker calls with the repaired application.
 *
 * @param named - Named package evidence for the original routes.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param r - Installation evidence for the selected release.
 */
export function checkNamedRubyWorkerPair(named,route,r)
{
	const p=r.publicCalls[route],{inputs,observations}=r.evidence,v=named[route];
	assert.deepEqual([v.tool,v.interpreter,v.digests],[p.tool,p.interpreter,p.archives]);
	const specs=[];assert.equal(v.resolution.length,2);
	for(const [i,key] of [route,"peer"].entries())
	{
		const a=r.releases[key],name=i?"workshop-peer":"workshop",full=name+"-1.0.0-x86_64-linux",sel=v.resolution[i];specs.push(full+".gemspec");
		assert.match(sel.toolVersion,/^\d+\.\d+\.\d+$/u);
		assert.deepEqual(sel,{requested: [name+"=1.0.0"],selected: name,version: "1.0.0",file: full+".gem",archive: a.archive.sha256,manager: "gem",toolVersion: sel.toolVersion,stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [...specs].sort()});
	}
	const programs=["consumer.rb","private-tokens.rb","identity-positions.rb","error-policy.rb"],src=Object.fromEntries(programs.map(f=>[f,inputs["tests/fixtures/ruby-host-workers/"+f]]));
	assert.deepEqual(v.sources,{"public.rb": p.client,...src});
	// Preserve the original application's byte order; canonical receipt JSON sorts object keys.
	const output=v.cold["public.rb"];assert.equal(sha256(output),p.stdout);assert.deepEqual(rubyWorkerClientResult(output),p.result);
	const o=observations[route],want={
		"public.rb": output
		, "consumer.rb": "Ruby worker: class identity, typed/IO/callback failures, stale scopes, peer retirement, zero live identities\n"
		, "private-tokens.rb": "Ruby worker: native peer/generation isolation and abandoned-token cleanup passed\n"
		, "identity-positions.rb": o.positions.observations[0]+"\n"};
	for(const [i,args] of ["forward catch","forward propagate","reverse catch","reverse propagate"].entries())want["error-policy.rb "+args]=o.errors.policy[i]+"\n";
	assert.deepEqual([v.cold,v.relocated,v.behavior],[want,want,hash(want)]);
}
/**
 * Collect the positions exercised by the Ruby worker.
 *
 * @param r - Installation evidence for the selected release.
 */
export async function repairedRubyWorkerPositions(r)
{
	const {candidate,verifier,evidence,hosted,builds}=r;assert.deepEqual([r.schemaVersion,r.scope,candidate,verifier,hosted.attempt],[1,"reinstalled-repaired-ruby-workers",workshopPackageProduct,repairedRubyWorkerProducer,1]);
	for(const k of ["run","job"])assert.ok(Number.isSafeInteger(hosted[k])&&hosted[k]>0);
	assert.match(r.log,/^[0-9a-f]{64}$/u);assert.deepEqual(Object.keys(hosted.uploads).sort(),["observations","ordinary","peer","reviewed"]);
	assert.equal(new Set(Object.values(hosted.uploads).map(u=>u.id)).size,4);
	for(const [key,u] of Object.entries(hosted.uploads))
	{assert.ok([u.bytes,u.id].every(v=>Number.isSafeInteger(v)&&v>0));assert.ok(u.bytes<=(key==="observations"?4:96)*2**20);assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);}
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/ruby-workers.json",import.meta.url));assert.equal(sha256(raw),"3c8443a171b5960d7fc07d83a3e4ef3d4c617c1e6bef3c3765718758d0fc6430");const old=JSON.parse(raw);
	const {inputs,observations,passes,captures}=evidence;assert.deepEqual(inputs,old.evidence.inputs);assert.deepEqual(r.witness,old.witness);
	for(const role of rubyWorkerRoutes)for(const k of ["name","version","publicIr","source","bindingIr"])assert.deepEqual(r.releases[role][k],old.releases[role][k]);
	const trial={releases: r.releases,observations};assert.deepEqual(builds,[hash(trial),hash(trial)]);assert.deepEqual(passes.map(p=>p.trial),builds);
	for(const p of passes)for(const [kind,terminal,pin] of [["build",p.buildTerminal,p.buildTap],["positions",p.positionTerminal,p.positionsTap]])
	{assert.equal(sha256(terminal),pin);checkRubyWorkerTap(terminal,kind,r.releases);}
	assert.notEqual(passes[0].buildTap,passes[1].buildTap);assert.notEqual(passes[0].positionsTap,passes[1].positionsTap);
	checkRubyWorkerBuilds(captures,r.releases);assert.equal(hash({schemaVersion: 1,candidate,verifier,inputs,trials: [trial,trial],captures}),r.comparison);
	const ids=rubyWorkerClientPositions(r);assert.deepEqual(Object.keys(r.named).sort(),roles);
	for(const route of roles)checkNamedRubyWorkerPair(r.named,route,r);return ids;
}
