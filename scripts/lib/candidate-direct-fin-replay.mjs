/** @file Authenticate all original direct Fin package handoffs and both independent trials per route. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {validatePackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeFinReviewedIr} from "../../tests/helpers/reviewed-fin-fixture.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinPackage} from "./candidate-direct-fin-package.mjs";
import {directFinTrial} from "./candidate-direct-fin-trial.mjs";
import {checkDirectFinDeclarations,directFinCallers,directFinContract,directFinReview,directFinRoutes,directFinSources,directFinTrees} from "./candidate-direct-fin.mjs";

export const directFinVerifier="66a7e113174987a08114c8aebc69e14ff3d8730c";
export const directFinSpec={
	groups: directFinRoutes
	, verifier: directFinVerifier
	, workflow: "candidate-direct-fin.yml"
	, tag: "ci/vo1224-direct-fin/"
	, title: "Install both independent fixed-bound Fin builds and relocate their public callers"
	, start: "clean build and installed Fin callers"
	, finish: "Verified both direct Fin releases: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check the exact inputs and install pinned Lean"

		, "Run each original archive installation and its relocated callers"
		, "Preserve both original receipts and content-addressed native archives"]
	, uploads: {native: ["c-family-direct-fin-"+corpusCandidate+"-",256]}
};
const hash=v=>sha256(canonicalJson(v)),hosts=Object.keys(directFinCallers),passes=["first","second"];
const review=nativeFinReviewedIr(),pkgCfg={name: "native-fin",version: "1.0.0"},cfg={schemaVersion: 1,modules: ["NativeFin"],targets: {c: pkgCfg,cpp: pkgCfg}};

/**
 * Reconstruct the package/observer agreement independently of the workflow's success conclusion.
 *
 * @param root - Root directory for this isolated replay.
 * @param origin - Verified producer and upload identities.
 * @param blob - Original archive or retained upload data.
 */
export async function replayDirectFinArchive(root,origin,blob)
{
	await assertTrialNames(root,[...directFinRoutes,"archives","comparison.json"]);
	const c=await readTrialJson(join(root,"comparison.json"));assert.equal(hash(c),origin.comparison);
	assert.deepEqual([c.candidate,c.verifier,hash(c.sources)],[corpusCandidate,directFinVerifier,directFinSources]);
	for(const [p,digest] of Object.entries(c.sources))assert.equal(sha256(blob(p)),digest);
	assert.equal(hash(review),directFinReview);const routes={},archives=new Set();
	for(const route of directFinRoutes)
	{
		const rd=join(root,route),reviewed=route==="reviewed-ir";await assertTrialNames(rd,passes);
		const proofs={},originals=[],checked=[];let release;
		for(const [i,pass] of passes.entries())
		{
			const d=join(rd,pass);
			await assertTrialNames(d,["package-set-receipt.json","package-set-receipt.json.sha256","model.json","lean-bridge.exports.json","trial.json","caller.c","caller.cpp",...reviewed?["api.binding-ir.json"]:[]]);
			assert.deepEqual(await readTrialJson(join(d,"lean-bridge.exports.json")),cfg);
			if(reviewed)assert.deepEqual(await readTrialJson(join(d,"api.binding-ir.json")),review);
			const receipt=await readTrialJson(join(d,"package-set-receipt.json"));validatePackageSetReceipt(receipt);
			assert.equal(await readFile(join(d,"package-set-receipt.json.sha256"),"utf8"),hash(receipt)+"  package-set-receipt.json\n");
			const modelBytes=await readFile(join(d,"model.json")),model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr);
			assert.equal(model.bindingIrSha256,binding);assert.equal(model.component.id,"native-fin@1.0.0");
			assert.equal(model.sourceIdentity.sourceTreeSha256,directFinTrees[route]);assert.equal(receipt.source.treeSha256,directFinTrees[route]);
			const reviewedSource=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(reviewedSource),reviewed);
			if(reviewed)assert.deepEqual([reviewedSource.path,reviewedSource.sourceSha256,reviewedSource.source],["api.binding-ir.json",directFinReview,canonicalJson(review)]);
			checkDirectFinDeclarations(model.bindingIr);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
			assert.equal(model.exports.length,7);assert.deepEqual(Object.fromEntries(model.exports.map(x=>[x.name,x.refinements])),directFinContract);
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),hosts);
			const identity={sourceTree: directFinTrees[route],binding,model: sha256(modelBytes),receipt: hash(receipt),archives: {}};
			for(const pkg of receipt.packages)
			{
				const h=pkg.target,[a]=pkg.artifacts;assert.deepEqual([pkg.ecosystem,pkg.name,pkg.version,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],[h,"native-fin","1.0.0","component","native-library-v1","embedded",[],1]);
				assert.equal(a.path,"archives/native-fin-1.0.0-"+h+".tar.gz");assert.match(a.sha256,/^[a-f0-9]{64}$/u);
				identity.archives[h]=a;assert.equal(sha256(await readFile(join(d,"caller."+h))),directFinCallers[h]);
				// Only inspect a large tarball once. The second original, separately authenticated
				// package-set receipt must name exactly those same bytes, model and runtime.
				if(!i)
				{
					const name=a.sha256+".tar.gz";assert.ok(!archives.has(name));archives.add(name);
					proofs[h]=directFinPackage(h,await readFile(join(root,"archives",name)),pkg,modelBytes);
				}
				assert.equal(pkg.runtimeIdentity,proofs[h].runtime);
			}
			if(i)assert.deepEqual(identity,release);else release=identity;
			const trial=await readTrialJson(join(d,"trial.json")),result=directFinTrial(trial,route,pass,identity,proofs);
			assert.deepEqual(result,c.groups[route][i]);assert.equal(result.semantic,origin.builds[route][i]);
			originals.push(trial);checked.push(result);
		}
		assert.equal(checked[0].semantic,checked[1].semantic);assert.notEqual(checked[0].original,checked[1].original);
		routes[route]={release,packages: proofs,originals};
	}
	assert.notEqual(routes[directFinRoutes[0]].release.receipt,routes[directFinRoutes[1]].release.receipt);
	await assertTrialNames(join(root,"archives"),[...archives]);assert.equal(archives.size,4);
	return {scope: "replayed-installed-direct-fin",schemaVersion: 1,comparison: c,routes};
}
