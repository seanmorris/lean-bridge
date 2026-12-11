/** @file Check the unchanged public recursive WIT programs and the library choices at each deployment prefix. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

/** Read the original public call contracts; archive and executable identities change on a new build. */
export async function recursiveWitReference()
{
	const bytes=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/wit-recursive.json",import.meta.url));
	assert.equal(sha256(bytes),"cb1d8db048c3e0f5420910651cbe2d6e78f014df117756401ece4415f0d649db");return JSON.parse(bytes).rows;
}
/**
 * Require authentic callers and results at install, after moving, and with a working old lib/ directory.
 *
 * @param r - One original recursive WIT observation.
 * @param prior - Pinned author identity, call contracts and fault results; never used as new execution evidence.
 */
export function checkRecursiveWitDeployment(r,prior)
{
	const {installed: v}=r,model=r.model,manifest=v.packageReceipt;
	assert.deepEqual([r.reviewed,model.sourceIdentity.sourceTreeSha256,r.sourceSha256,r.documentation.consumerSha256],[prior.path==="reviewed-ir",prior.tree,prior.source,prior.programs.documentation]);
	assert.deepEqual([r.checkedSourceUnchanged,r.witOnly,r.deterministicReassembly,r.compilerFreeReassembly,r.rejectsRegeneratedSourceDrift],[true,true,true,true,9]);
	assert.deepEqual([v.sourceFreeInstallation,v.compilerFreeExecution,v.sourceAndHandoffRemovedBeforeExecution,v.publicHeadersOnly,v.offline,v.nodelete],[true,true,true,true,true,true]);
	assert.deepEqual([v.archiveSha256,r.package.artifacts.length],[r.package.artifacts[0].sha256,1]);
	assert.deepEqual([v.resultFaults,v.repeatExecutions,v.observations.length],[prior.faults,2,2]);
	const expected={typed: prior.typed,values: prior.values,documentation: prior.documentation},methods=Object.keys(prior.programs).sort();
	assert.deepEqual(v.observations,[expected,expected]);
	assert.deepEqual(Object.keys(v.probes).sort(),[...methods,"boundary.so"].sort());
	for(const [name,b] of Object.entries(v.probes))
	{
		assert.equal(b.sourceSha256,prior.programs[name==="boundary.so"?"boundary":name]);assert.match(b.executableSha256,/^[0-9a-f]{64}$/u);
	}
	const paths=Object.keys(manifest.files).filter(n=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(n)).sort();
	assert.equal(paths.length,6);assert.equal(paths.filter(n=>/^lib\/libcomponent_[a-f0-9]{20}\.so$/u.test(n)).length,1);
	for(const name of ["libstructured.so","libstructured_wasmtime.so","libwasmtime.so","libleanshared.so","liblean_bridge_native.so"])assert.ok(paths.includes("lib/"+name));
	assert.deepEqual(v.libraries,Object.fromEntries(paths.map(p=>[p,manifest.files[p]])));
	assert.deepEqual(Object.keys(v.stages).sort(),["installed","moved","reoccupied"]);
	for(const [stage,{providers,observation}] of Object.entries(v.stages))
	{
		assert.deepEqual(observation,expected);assert.deepEqual(Object.keys(providers).sort(),methods);
		const prefix=stage==="installed"?"installed sdk":"relocated";
		const selected=Object.fromEntries(paths.map(p=>[basename(p),{file: prefix+"/"+p,sha256: manifest.files[p].sha256}]));
		for(const m of methods)assert.deepEqual(providers[m],selected,m+" "+stage);
	}
}
