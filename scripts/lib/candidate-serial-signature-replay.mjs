/** @file Bind each author's two independently retained releases, compiler model and installed-caller trials. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {composerDeclarations,composerSignatures} from "./candidate-composer-signatures.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
const hash=x=>sha256(canonicalJson(x)),passes=["first","second"],file="package-set-receipt.json",side=file+".sha256";
/**
 * Run an independent signature replay for the selected author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param id - Identifier of the selected test suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param verifier - Revision of the independent verifier.
 * @param origin - Verified producer and upload identities.
 * @param inputs - Pinned source files and tool inputs.
 * @param lane - Target-specific installation and verification settings.
 */
export async function replaySignatureRoute(root,id,route,verifier,origin,inputs,lane)
{
	const {host,pins,settings}=lane,repair=typeof lane.checkColdBuild==="function";assert.ok(directFinRoutes.includes(route));
	const tree=pins.trees[route],reviewed=route==="reviewed-ir",review=inputs.review;
	const declarations=lane.declarations??(ir=>composerDeclarations(id,ir));
	assert.equal(hash(inputs.sources),pins.sources);assert.equal(hash(review),pins.reviewSha);declarations(review);
	const group=await readTrialJson(join(root,"group.json"));
	assert.deepEqual([group.candidate,group.verifier,group.route,group.sources,group.bounds],[repair?workshopPackageProduct:corpusCandidate,verifier,route,inputs.sources,{[host]: sha256(inputs.bounds[host])}]);
	lane.tools(group.tools);
	const config=lane.config?lane.config(route):{schemaVersion: 1,modules: [composerSignatures[id].module],...reviewed?{}:inputs.ordinary,targets: settings};
	const separateSecond=lane.retainSecond??!repair;
	await assertTrialNames(root,["group.json","handoff",...separateSecond?["second-handoff"]:[],...passes]);const records={};
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass),handoff=join(root,i&&separateSecond?"second-handoff":"handoff"),defaults=id==="defaults";
		await assertTrialNames(dir,[file,side,"model.json","lean-bridge.exports.json","trial.json","records",...reviewed?["api.binding-ir.json"]:[],...defaults?["compiler"]:[]]);
		for(const n of [file,side])assert.deepEqual(await readFile(join(dir,n)),await readFile(join(handoff,n)));
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),review);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,file)}),archives=lane.archives(receipt.packages);
		await checkFinHandoffTree(handoff,[file,side,...Object.values(archives).map(a=>a.path)]);assert.equal(receipt.source.treeSha256,tree);
		const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),binding=hashBindingIr(model.bindingIr);
		assert.equal(bytes.toString(),canonicalJson(model));assert.equal(model.bindingIrSha256,binding);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
		assert.equal(model.sourceIdentity.sourceTreeSha256,tree);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
		if(reviewed)
		{const v=model.sourceIdentity.reviewedBindingIr;assert.deepEqual([v.path,v.sourceSha256,v.source],["api.binding-ir.json",pins.reviewSha,canonicalJson(review)]);}
		let contract=declarations(model.bindingIr);
		if(lane.checkModel)lane.checkModel(model,contract);
		if(lane.contractFromModel)contract=lane.contractFromModel(model,route);
		if(defaults)
		{
			contract=await lane.defaults({dir,model,reviewed});
		}else if(id==="dependent")
		{
			contract=Object.fromEntries(model.exports.map(e=>[e.name,e.refinements]));assert.equal(model.exports.length,2);assert.deepEqual(contract,liveRefinements);
		}
		const release={sourceTree: tree,binding,model: sha256(bytes),receipt: result.receiptSha256,archives,contract};
		const {packages,check}=await lane.packages({id,dir,handoff,receipt,model,bytes,release,group,reviewed});
		const trial=await readTrialJson(join(dir,"trial.json"));assert.deepEqual([trial.pass,trial.route,trial.release,Object.keys(trial.clients)],[pass,route,release,[host]]);
		if(repair)lane.checkColdBuild({id,config,route,pass,trial,packages,release,model,receipt});
		const observations={[host]: await check(trial)};
		const semantic=hash({release,observations});assert.deepEqual(group.trials[i],{original: hash(trial),semantic});assert.equal(semantic,origin.builds[id][route][i]);
		records[pass]={packages,trial};
	}
	assert.equal(group.trials.length,2);assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	assert.deepEqual(records.first.packages,records.second.packages);return {group,records};
}
