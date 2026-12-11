/** @file Check the unchanged public recursive WIT programs and the library choices at each deployment prefix. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports,nativeRecursiveCallableArities} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {checkWitRecursiveBuild} from "./candidate-wit-recursive-build.mjs";

export const recursiveWitProduct="c601940973e36c37c08b118f29538180f435b2ae",recursiveWitHarness="b1ba5508940a8bc2af97183e6b7aaca2e556c8e2";
export const recursiveWitSuite="wit-recursive-callable-package",recursiveWitTest="tests/"+recursiveWitSuite+".test.mjs";
export const recursiveWitOverlay=["wit-recursive-callable-packages","pkg-config-arguments","owned-native-relocation","stock-native-callers"].map(n=>"tests/helpers/"+n+".mjs");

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
	checkRecursiveWitStages(v.stages,v.libraries,methods,expected);
}

/**
 * Check every method against the actual provider prefix, not only the SO name or digest.
 *
 * @param stages - Installed, moved and reoccupied observations.
 * @param libraries - Complete verified SDK library inventory.
 * @param methods - Public compiled programs.
 * @param expected - Original typed, values and documentation behavior.
 */
export function checkRecursiveWitStages(stages,libraries,methods,expected)
{
	const paths=Object.keys(libraries);assert.deepEqual(Object.keys(stages).sort(),["installed","moved","reoccupied"]);
	for(const [stage,{providers,observation}] of Object.entries(stages))
	{
		assert.deepEqual(observation,expected);assert.deepEqual(Object.keys(providers).sort(),methods);
		const prefix=stage==="installed"?"installed sdk":"relocated";
		const selected=Object.fromEntries(paths.map(p=>[basename(p),{file: prefix+"/"+p,sha256: libraries[p].sha256}]));
		for(const m of methods)assert.deepEqual(providers[m],selected,m+" "+stage);
	}
}

/**
 * Authenticate both package sets and both corresponding author inputs before attributing any deployments.
 *
 * @param folder - One retained original build.
 * @param shared - Independently checked original archive root after deduplicating the second build.
 */
export async function inspectRecursiveWitBuild(folder,shared)
{
	const ref=await recursiveWitReference(),raw=await readFile(join(folder,"report.json")),report=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(report));assert.deepEqual(report.observations.map(v=>v.reviewed),[false,true]);
	const rows=await checkWitRecursiveBuild(folder,recursiveWitSuite,shared,(b,root)=>readClosedPackageTarGz(b,{root}));
	for(const [i,row] of rows.entries())
	{
		const prior=ref[i],obs=report.observations[i],dir=join(folder,row.path),identity=obs.model.sourceIdentity;
		checkRecursiveWitDeployment(obs,prior);
		for(const k of ["tree","source","contract","programs","typed","values","faults","documentation"])assert.deepEqual(row[k],prior[k],k);
		const cfg={schemaVersion: 1,modules: ["Structured"],targets: {"wit-wasi": {name: "structured",version: "1.0.0"}},...i===0?{exports: nativeRecursiveCallableExports,arities: nativeRecursiveCallableArities}:{}};
		const source=canonicalJson(cfg);assert.equal(await readFile(join(dir,"lean-bridge.exports.json"),"utf8"),source);
		assert.deepEqual([identity.exportConfigurationSource,identity.exportConfigurationSha256],[source,sha256(source)]);
		if(i===1)
		{
			const review=canonicalJson(nativeRecursiveCallableReviewedIr());assert.equal(await readFile(join(dir,"reviewed.binding-ir.json"),"utf8"),review);
			assert.deepEqual([identity.reviewedBindingIr.path,identity.reviewedBindingIr.source,identity.reviewedBindingIr.sourceSha256],["reviewed.binding-ir.json",review,sha256(review)]);
		}
		row.stages=obs.installed.stages;
	}
	return rows;
}
