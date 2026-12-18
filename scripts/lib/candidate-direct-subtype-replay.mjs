/** @file Reopen four different archive formats and relate their public callers to the exact common native model. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,directSite,subtypeHosts,subtypeObserved,subtypePins,subtypeTargets} from "./candidate-direct-subtype.mjs";
import {checkManagedPackageTrace,inspectNugetEntry} from "./candidate-managed-specialization-replay.mjs";
import {composerDependency,checkComposerInstallations,inspectComposerPackageEntry} from "./candidate-composer-package-replay.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {checkFinVendor,openPortableRelease} from "./candidate-language-fin-archives.mjs";

const hash=x=>sha256(canonicalJson(x));
/**
 * Check a direct Subtype trial against its binding model and original clients.
 *
 * @param options - Compiler receipt, release artifacts and downstream tool identities.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.pass - First or second isolated build.
 * @param options.trial - Selected application trial.
 * @param options.receipt - Authenticated package receipt.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.callerTools - Toolchain used by the downstream caller.
 * @param options.packages - Packages supplied to the installed application.
 */
export function checkDirectTrial({route,pass,trial,receipt,modelBytes,inputs,callerTools,packages})
{
	const m=JSON.parse(modelBytes),t=trial,ir=m.bindingIr;assert.deepEqual([t.route,t.pass],[route,pass]);
	assert.equal(reviewedContractDifference(inputs.review,ir),null);checkSubtypeDeclaration(ir);
	assert.equal(m.exports.filter(x=>x.name==="StructuralSubtypes.scalar").length,1);
	assert.deepEqual(m.exports.find(x=>x.name==="StructuralSubtypes.scalar").refinements,directSite);
	assert.deepEqual([m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256],[hashBindingIr(ir),subtypePins.trees[route]]);
	assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
	if(route==="reviewed-ir")assert.equal(m.sourceIdentity.reviewedBindingIr.sourceSha256,subtypePins.review);
	const release=t.release;assert.deepEqual([release.sourceTree,release.binding,release.model,release.receipt],[subtypePins.trees[route],m.bindingIrSha256,sha256(modelBytes),hash(receipt)]);
	const observations=checkDirectClients(route,t.clients,inputs,callerTools,packages);
	return {semantic: hash({release,observations}),original: hash(t)};
}
/**
 * Recheck both public callers against the exact opened package, even when reading a compact receipt.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param clients - Downstream applications selected for this suite.
 * @param inputs - Pinned source files and tool inputs.
 * @param callerTools - Toolchain used by the downstream caller.
 * @param packages - Packages supplied to the installed application.
 */
export function checkDirectClients(route,clients,inputs,callerTools,packages)
{
	assert.deepEqual(Object.keys(subtypeHosts).sort(),Object.keys(clients).sort());const observations={};
	for(const [h,{target}] of Object.entries(subtypeHosts))
	{
		const c=clients[h],p=packages[target],o=subtypeObserved(h,c);
		const callers=[inputs.client[h],inputs.bounds[h]].map(b=>adaptSubtypeCaller(b,route));
		assert.deepEqual(o.callers,callers.map(b=>sha256(b)));assert.equal(o.archive,p.archive);
		if(h==="dotnet")checkManagedPackageTrace(h,c,p,null,o.callers);
		if(h==="php-native")
		{
			assert.deepEqual(c.observations.map(x=>x.strict),callers.map(b=>sha256(strictFinPhp(b))));
			checkComposerInstallations(c,p.composer,callerTools.php);
		}
		if(h==="rust")
		{assert.equal(c.registry,p.vendor.archive);assert.equal(c.sourceRemoved,true);
			assert.match(c.lock,/^[0-9a-f]{64}$/u);assert.deepEqual(Object.keys(c.executables).sort(),["bounds","consumer"]);
			for(const v of Object.values(c.executables))assert.match(v,/^[0-9a-f]{64}$/u);}
		if(h==="ruby")assert.match(c.interpreter,/^[0-9a-f]{64}$/u);
		observations[h]=o;
	}
	return observations;
}

/**
 * Unpack the original uploads, not a producer-provided summary of their contents.
 *
 * @param root - Root directory for this isolated replay.
 * @param modelBytes - Original serialized binding model.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function openDirectPackages(root,modelBytes,inputs)
{
	const handoff=join(root,"handoff"),name="package-set-receipt.json",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});
	const m=JSON.parse(modelBytes),packages={},archives={},tools=await composerDependency(inputs.load);
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(subtypeTargets).sort());
	assert.equal(receipt.source.treeSha256,m.sourceIdentity.sourceTreeSha256);
	assert.deepEqual(await nativeArtifactPaths(handoff),[name,name+".sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
	let vendor;
	for(const p of receipt.packages)
	{
		const target=p.target;archives[target]=p.artifacts;assert.equal(p.artifacts.length,1);const archive=p.artifacts[0].sha256;
		if(target==="nuget")packages[target]=await inspectNugetEntry(handoff,p,{binding: m.bindingIrSha256},modelBytes,subtypeTargets[target]);
		else if(target==="php-native")
		{
			const composer=await inspectComposerPackageEntry(handoff,p,result.receiptSha256,subtypeTargets[target],modelBytes,inputs.load,tools,"LeanStructuralsubtypes");
			packages[target]={archive,runtime: p.runtimeIdentity,composer};
		}else
		{
			const {members,base,embedded,inner,lock}=await openPortableRelease(handoff,p,"structuralsubtypes");
			assert.deepEqual(members.get(base+"component/model.json"),modelBytes);assert.deepEqual(JSON.parse(members.get(base+"component/binding-ir.json")),m.bindingIr);
			assert.deepEqual(embedded.sourceIdentity,m.sourceIdentity);assert.equal(embedded.bindingIrSha256,m.bindingIrSha256);
			assert.equal(embedded.runtimeIdentity,p.runtimeIdentity);assert.equal(sha256(members.get(base+"runtime.json")),p.runtimeIdentity);
			const api=members.get(target==="cargo"?"src/lib.rs":"lib/lean_bridge/structuralsubtypes.rb");assert.ok(api);
			packages[target]={archive,inner,api: sha256(api),files: hash(embedded.files),runtime: p.runtimeIdentity};
			if(target==="cargo")
			{
				const dir=join(root,"vendor");vendor=JSON.parse(await readFile(join(dir,"dependencies.json")));
				packages[target].vendor=await checkFinVendor(dir,lock,vendor);
			}
		}
		assert.equal(packages[target].archive,archive);
	}
	assert.equal(new Set(Object.values(packages).map(p=>p.runtime)).size,1);assert.ok(vendor);
	return {receipt,packages
		, release: {
			sourceTree: receipt.source.treeSha256
			, binding: m.bindingIrSha256
			, model: sha256(modelBytes)
			, receipt: result.receiptSha256
			, archives
			, contract: {declaration: "StructuralSubtypes.scalar",site: directSite,vendor}}};
}
