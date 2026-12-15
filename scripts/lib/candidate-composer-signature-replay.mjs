/** @file Match two separately uploaded author routes and their independent package sets to recorded caller output. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {checkDefaultSites} from "./candidate-managed-defaults.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {composerSignatures,composerDeclarations,phpSignaturePins,repairedPhpSignatureSources,composerSetting,composerObservations,phpHash as hash} from "./candidate-composer-signatures.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {replayComposerPackage,checkComposerInstallations} from "./candidate-composer-package-replay.mjs";

export const composerHostIds={run: 48282814093,job: 148229566310},phpVerifier="4d2ff15d962c425c454869b45cee5fd29b315d38";
const ids=Object.keys(composerSignatures),host="php-native",passes=["first","second"],file="package-set-receipt.json",side=file+".sha256";
export const composerHostSpec={
	groups: routes
	, verifier: phpVerifier
	, workflow: "candidate-composer-signatures.yml"
	, tag: "ci/vo1224-composer-signatures/"
	, title: "Installed PHP defaults, dependent bounds and specializations"
	, batches: Object.fromEntries(ids.map(id=>[id,{start: "clean native PHP "+id+" build and installed signature callers",finish: "Verified native PHP "+id+" signature routes: "}]))
	, steps: ["Check out the verifier","Check out the immutable candidate","Install pinned Lean and PHP 8.3 CLI tools",...ids.flatMap(id=>["Install and run "+id+" Composer callers",...routes.map(r=>"Retain "+id+" "+r+" Composer evidence")])]
	, uploads: Object.fromEntries(ids.flatMap(id=>routes.map(r=>[id+"-"+r,["composer-signatures-"+id+"-"+r+"-"+corpusCandidate+"-",220]])))};
/**
 * Reinstall the Composer release and compare its caller with the authenticated producer.
 *
 * @param root - Root directory for this isolated replay.
 * @param id - Identifier of the selected test suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param inputs - Pinned source files and tool inputs.
 * @param dependency - Required downstream dependency for the application.
 * @param repairVerifier - Verifier revision used for the repaired release.
 */
export async function replayComposerRoute(root,id,route,origin,inputs,dependency,repairVerifier)
{
	const repair=repairVerifier!==undefined;if(repair)assert.match(repairVerifier,/^[a-f0-9]{40}$/u);
	const s=composerSignatures[id],pins=phpSignaturePins[id],tree=pins.trees[route],{review,load}=inputs,reviewed=route==="reviewed-ir";
	assert.ok(routes.includes(route));assert.equal(hash(inputs.sources),repair?repairedPhpSignatureSources[id]:pins.sources);
	const namespace={defaults: "LeanDefaults",dependent: "LeanDependentfin",specializations: "LeanSpecialized"}[id];
	const reviewHash=s.reviewPin??"9eeaf66d36179833abfec6748f5bf666760af36d29a7fcbe3577e99ab956d97e";assert.equal(hash(review),reviewHash);
	const settings=composerSetting(s),config={schemaVersion: 1,modules: [s.module],...reviewed?{}:inputs.ordinary,targets: settings};
	const group=await readTrialJson(join(root,"group.json"));
	assert.deepEqual([group.candidate,group.verifier,group.route,group.sources,group.bounds],[repair?workshopPackageProduct:corpusCandidate,repair?repairVerifier:phpVerifier,route,inputs.sources,{[host]: sha256(inputs.bounds[host])}]);
	await assertTrialNames(root,["group.json","handoff",...repair?[]:["second-handoff"],...passes]);const records={};
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass),handoff=join(root,i&&!repair?"second-handoff":"handoff");
		await assertTrialNames(dir,[file,side,"lean-bridge.exports.json","model.json","trial.json",...reviewed?["api.binding-ir.json"]:[],...id==="defaults"?["compiler"]:[]]);
		for(const n of [file,side])assert.deepEqual(await readFile(join(dir,n)),await readFile(join(handoff,n)));
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),review);
		const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(model));
		assert.equal(model.bindingIrSha256,hashBindingIr(model.bindingIr));assert.equal(reviewedContractDifference(review,model.bindingIr),null);
		assert.equal(model.sourceIdentity.sourceTreeSha256,tree);const reviewedSource=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(reviewedSource),reviewed);
		if(reviewed)assert.deepEqual([reviewedSource.path,reviewedSource.sourceSha256,reviewedSource.source],["api.binding-ir.json",reviewHash,canonicalJson(review)]);
		const pkg=await replayComposerPackage(handoff,settings[host],bytes,load,dependency,namespace);
		let contract=composerDeclarations(id,model.bindingIr);
		if(id==="defaults")
		{
			checkDefaultSites(model.bindingIr,reviewed?"value0":"arg0");const {optionalParameterNativeRecordNames: names,checkOptionalParameterNativeComponentRecords: check}=await load("tests/helpers/optional-parameter-packages.mjs");
			await assertTrialNames(join(dir,"compiler"),names);
			const read=async n=>{const b=await readFile(join(dir,"compiler",n));assert.equal(sha256(b),pkg.compiler[n]);return b;};
			contract=await check(read,"");assert.equal(contract.authenticatedDefaults,7);
		}else if(id==="dependent")
		{
			contract=Object.fromEntries(model.exports.map(e=>[e.name,e.refinements]));assert.equal(model.exports.length,2);assert.deepEqual(contract,liveRefinements);
		}
		const release={sourceTree: tree,binding: pkg.binding,model: pkg.model,receipt: pkg.receipt,archives: {[host]: [pkg.artifact]},contract};
		const trial=await readTrialJson(join(dir,"trial.json"));assert.deepEqual([trial.pass,trial.route,trial.release,Object.keys(trial.clients)],[pass,route,release,[host]]);
		const c=trial.clients[host];checkComposerInstallations(c,pkg,group.tools);const obs=composerObservations(id,inputs,host,c),semantic=hash({release,observations: {[host]: obs}});
		assert.deepEqual(group.trials[i],{original: hash(trial),semantic});assert.equal(semantic,origin.builds[id][route][i]);
		records[pass]={pkg,trial};
	}
	assert.deepEqual(records.first.pkg,records.second.pkg);assert.equal(group.trials.length,2);assert.notEqual(group.trials[0].original,group.trials[1].original);return {group,records};
}
