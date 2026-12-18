/** @file Authenticate both CPAN distributions and replay every interpreter-specific install trace. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {checkGeneratedPerlSources} from "./candidate-perl-signature-replay.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {checkPerlTrialRecords} from "./candidate-perl-direct-fin-replay.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,directSite} from "./candidate-direct-subtype.mjs";
import {perlSubtypeObserved,perlSubtypePins,perlSubtypeSettings} from "./candidate-perl-direct-subtype.mjs";

const hash=v=>sha256(canonicalJson(v)),name="package-set-receipt.json",passes=["first","second"],routes=["ordinary-source","reviewed-ir"];
export const perlDirectSubtypeOrigin={run: 48385662783,job: 148595323639};
export const perlDirectSubtypeSpec={
	groups: routes
	, verifier: "9cc19de99e8da1db53078fd0534d891f80fe03af"
	, workflow: "candidate-perl-direct-subtype.yml"
	, tag: "ci/vo1224-perl-direct-subtype/"
	, title: "Install both direct Subtype CPAN distributions on all four Perl ABIs"
	, start: "clean CPAN build and installed direct Subtype callers"
	, finish: "Verified CPAN direct Subtype routes: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable inputs and install pinned Lean"
		, "Verify or build four version and threading combinations"
		, "Run both clean builds with prebuilt and XS-only consumers"
		, ...routes.map(r=>"Retain "+r+" CPAN packages and all original installations")]
	, uploads: Object.fromEntries(routes.map(r=>[r,["perl-direct-subtype-"+r+"-"+corpusCandidate+"-",256]]))};

/**
 * Verify the Subtype trial against its CPAN packages and caller.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkedPerlSubtypeTrial(t,route,pass,release,packages,inputs)
{
	assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,release,["perl"]]);
	const c=t.clients.perl;assert.equal(c.route,route);
	const observed=perlSubtypeObserved("perl",c,inputs,route);checkPerlInstallBindings(c,packages,packages.interpreters);
	return {semantic: hash({release,observations: {perl: observed}}),original: hash(t)};
}
/**
 * Open the original Subtype builds for an author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param inputs - Pinned source files and tool inputs.
 * @param config - Original author and consumer configuration.
 */
export async function openPerlSubtypeRoute(root,route,origin,inputs,config)
{
	assert.ok(routes.includes(route));const reviewed=route==="reviewed-ir",handoff=join(root,"handoff"),tree=perlSubtypePins.trees[route];
	const group=await readTrialJson(join(root,"group.json"));
	assert.deepEqual(group,{candidate: corpusCandidate,verifier: perlDirectSubtypeSpec.verifier,route,sources: inputs.sources,bounds: {perl: sha256(inputs.bounds.perl)},tools: group.tools,trials: group.trials});
	await assertTrialNames(root,["group.json","handoff",...passes]);
	const raw=await readFile(join(root,"first","model.json")),m=JSON.parse(raw);
	checkSubtypeDeclaration(m.bindingIr);assert.equal(reviewedContractDifference(inputs.review,m.bindingIr),null);
	assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));assert.equal(m.sourceIdentity.sourceTreeSha256,tree);
	assert.equal(m.moduleName,perlSubtypeSettings.cpan.module);assert.deepEqual(m.exports.filter(e=>e.name==="StructuralSubtypes.scalar").map(e=>e.refinements),[directSite]);
	assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),reviewed);
	if(reviewed)assert.deepEqual([m.sourceIdentity.reviewedBindingIr.sourceSha256,m.sourceIdentity.reviewedBindingIr.source],[hash(inputs.review),canonicalJson(inputs.review)]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)}),archives=perlFinArchives(receipt.packages);
	const release={sourceTree: tree,binding: m.bindingIrSha256,model: sha256(raw),receipt: result.receiptSha256,archives,contract: directSite};
	assert.equal(receipt.source.treeSha256,tree);await checkFinHandoffTree(handoff,[name,name+".sha256",archives.component.path,archives.runtime.path]);
	const runtime=receipt.packages.find(p=>p.role==="runtime"),packages={interpreters: group.tools.executables},opened={};
	const {generatePerlBindingPackage}=await inputs.load("src/backends/perl/generate.mjs");
	for(const p of receipt.packages)
	{
		const component=p.role==="component",detail={};assert.deepEqual(p.requires,component?[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]:[]);
		if(component)assert.deepEqual([p.name,p.version],["LeanBridge-StructuralSubtypes",perlSubtypeSettings.cpan.version]);
		const o=await verifiedPerlDistribution(handoff,p,perlSubtypeSettings.cpan.module,(files,manifest)=>{
			if(!component)return;const native=JSON.parse(files.get("native-component.json"));
			assert.deepEqual([native.sourceIdentity,native.bindingIrSha256,native.modelSha256],[m.sourceIdentity,release.binding,release.model]);
			assert.deepEqual(files.get("model.json"),raw);assert.deepEqual(JSON.parse(files.get("binding-ir.json")),m.bindingIr);
			checkGeneratedPerlSources(files,manifest,m,native,p.version,runtime.version,generatePerlBindingPackage);
			detail.xs=manifest.files[manifest.xs];detail.module=manifest.files["lib/LeanBridge/StructuralSubtypes.pm"];assert.match(detail.module,/^[0-9a-f]{64}$/u);
		});
		const x=o.manifest;assert.equal(x.runtimeVersion,runtime.version);opened[p.role]=o;
		packages[p.role]={...detail
			, archive: o.archive
			, manifest: hash(x)
			, files: hash(x.files)
			, runtime: p.runtimeIdentity
			, bindingRuntime: x.runtimeIdentity
			, requires: p.requires
			, name: p.name
			, version: p.version
			, prebuilt: x.prebuilt.map(v=>({abi: v.abi,payload: x.files[v.path]}))};
	}
	for(const k of ["runtime","bindingRuntime"])assert.equal(packages.component[k],packages.runtime[k]);
	const caller=sha256(adaptSubtypeCaller(inputs.client.perl,route)),originals={};assert.equal(group.trials.length,2);
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass);await assertTrialNames(dir,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json","records",...reviewed?["api.binding-ir.json"]:[]]);
		for(const f of [name,name+".sha256"])assert.deepEqual(await readFile(join(dir,f)),await readFile(join(handoff,f)));
		assert.deepEqual(await readFile(join(dir,"model.json")),raw);assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),inputs.review);
		const t=await readTrialJson(join(dir,"trial.json")),actual=checkedPerlSubtypeTrial(t,route,pass,release,packages,inputs);
		await checkPerlTrialRecords(t,dir,opened,caller);assert.deepEqual(actual,group.trials[i]);assert.equal(actual.semantic,origin.builds[route][i]);originals[pass]=t.clients.perl;
	}
	assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	return {group,release,packages,originals,opened,receipt};
}
