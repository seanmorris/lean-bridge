/** @file Replay the same two-build Fin release contract across downstream package formats. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {reviewedScalarHostIr} from "../../tests/helpers/reviewed-scalar-host-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkDirectFinDeclarations,directFinContract,directFinRoutes} from "./candidate-direct-fin.mjs";
import {portableFinReview} from "./candidate-direct-fin-portable.mjs";
const hash=v=>sha256(canonicalJson(v)),passes=["first","second"];
/**
 * The receipt reader validates paths and bytes; also reject extra siblings at every level of the handoff.
 *
 * @param root - Root directory for this isolated replay.
 * @param paths - Expected handoff entries.
 */
export async function checkFinHandoffTree(root,paths)
{
	const dirs=new Map();
	for(const path of paths)
	{
		const parts=path.split("/");assert.ok(parts.every(k=>/^[A-Za-z0-9@._+-]+$/u.test(k)&&k!=="."&&k!==".."));
		for(let i=0;i<parts.length;++i)
		{const dir=parts.slice(0,i).join("/");if(!dirs.has(dir))dirs.set(dir,new Set());dirs.get(dir).add(parts[i]);}
	}
	for(const [dir,entries] of dirs)await assertTrialNames(join(root,dir),entries);
}
/**
 * Package-specific hooks inspect every archive and validate the actual executions, never just a summary.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param blob - Original archive or retained upload data.
 * @param lane - Target-specific installation and verification settings.
 */
export async function replayDirectFinHostRoute(root,route,origin,blob,lane)
{
	assert.ok(directFinRoutes.includes(route));const reviewed=route==="reviewed-ir",handoff=join(root,"handoff"),group=await readTrialJson(join(root,"group.json"));
	const component=lane.component??"native-fin",review=reviewedScalarHostIr(component),reviewSha=lane.reviewSha??portableFinReview;
	await assertTrialNames(root,["handoff","group.json",...passes]);
	const product=lane.product??corpusCandidate;assert.ok(product===corpusCandidate||(product===workshopPackageProduct&&typeof lane.checkCapture==="function"));
	assert.deepEqual([group.candidate,group.verifier,group.route,hash(group.sources),group.bounds],[product,lane.verifier,route,lane.sources,lane.bounds]);
	for(const [p,d] of Object.entries(group.sources))assert.equal(sha256(blob(product,p)),d);
	lane.inputs(group,blob);
	const name="package-set-receipt.json",side=name+".sha256",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});
	assert.equal(receipt.source.treeSha256,lane.trees[route]);assert.deepEqual([...new Set(receipt.packages.map(p=>p.target))].sort(),Object.keys(lane.settings).sort());
	const artifacts=lane.archives?lane.archives(receipt.packages):Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]));
	await checkFinHandoffTree(handoff,[name,side,...Object.values(artifacts).flat().map(a=>a.path)]);
	const modelBytes=await readFile(join(root,"first/model.json")),model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr);
	assert.deepEqual([model.component.id,model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256],[component+"@1.0.0",binding,lane.trees[route]]);
	checkDirectFinDeclarations(model.bindingIr);assert.equal(hash(review),reviewSha);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
	assert.equal(model.exports.length,7);assert.deepEqual(Object.fromEntries(model.exports.map(e=>[e.name,e.refinements])),directFinContract);
	const rev=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(rev),reviewed);if(reviewed)assert.deepEqual([rev.path,rev.sourceSha256,rev.source],["api.binding-ir.json",reviewSha,canonicalJson(review)]);
	const release={sourceTree: lane.trees[route],binding,model: sha256(modelBytes),receipt: result.receiptSha256,archives: artifacts};
	const {replayContext,...facts}=await lane.open({root,handoff,artifacts,receipt,modelBytes,release,group,blob,route}),originals=[];
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass);await assertTrialNames(dir,[name,side,"model.json","lean-bridge.exports.json","trial.json",...reviewed?["api.binding-ir.json"]:[],...(lane.extraEntries??[])]);
		for(const f of [name,side])assert.deepEqual(await readFile(join(dir,f)),await readFile(join(handoff,f)));
		assert.deepEqual(await readFile(join(dir,"model.json")),modelBytes);
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),lane.config?.(route)??{schemaVersion: 1,modules: ["NativeFin"],targets: lane.settings});if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),review);
		const t=await readTrialJson(join(dir,"trial.json"));if(lane.checkCapture)lane.checkCapture(t.capture,{route,pass,release,receipt,model,config: await readTrialJson(join(dir,"lean-bridge.exports.json"))});
		const row=await lane.trial(t,route,pass,release,facts,dir,replayContext);
		assert.deepEqual(row,group.trials[i]);assert.equal(row.semantic,origin.builds[route][i]);originals.push(t);
	}
	assert.equal(group.trials.length,2);assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	return {group,release,...facts,originals};
}
