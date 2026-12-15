/** @file Authenticate both complete archive sets independently before comparing their installed observations. */
import assert from "node:assert/strict";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {envelopeCaller,envelopeHosts,envelopeModel,envelopeObserved,envelopePins,envelopeTargets} from "./candidate-recursive-envelope.mjs";
import {checkManagedPackageTrace,inspectNugetEntry} from "./candidate-managed-specialization-replay.mjs";
import {checkComposerInstallations,inspectComposerPackageEntry} from "./candidate-composer-package-replay.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";

const hash=v=>sha256(canonicalJson(v));
/**
 * Verify the libraries loaded from the Composer and NuGet releases.
 *
 * @param observation - Libraries observed by the deployed application.
 * @param composer - Resolved Composer deployment.
 * @param nuget - Resolved NuGet deployment.
 * @param tools - Recorded toolchain and executable identities.
 */
export function checkEnvelopeLibraries(observation,composer,nuget,tools)
{
	const report=JSON.parse(observation.outputs[0][0]),libs=Object.fromEntries(Object.entries(composer.libs).map(([p,id])=>[basename(p),id.sha256]));
	assert.deepEqual(report.nativeLibraries,libs);assert.equal(report.hostVersion,tools.php.version);
	const component=Object.keys(libs).filter(p=>/^libcomponent_/.test(p));assert.equal(component.length,1);
	assert.equal(libs[component[0]],nuget.component);assert.equal(composer.runtime,nuget.runtime);
}
/**
 * Check both downstream Envelope clients against the selected packages.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param clients - Downstream applications selected for this suite.
 * @param inputs - Pinned source files and tool inputs.
 * @param tools - Recorded toolchain and executable identities.
 * @param packages - Packages supplied to the installed application.
 */
export function checkEnvelopeClients(route,clients,inputs,tools,packages)
{
	assert.deepEqual(Object.keys(clients).sort(),Object.keys(envelopeHosts).sort());const observations={};
	for(const [profile,{target}] of Object.entries(envelopeHosts))
	{
		const c=clients[profile],p=packages[target],o=envelopeObserved(profile,c),source=envelopeCaller(profile,inputs.client[profile],route);
		const calls=[source,inputs.bounds[profile]];assert.deepEqual(o.callers,calls.map(b=>sha256(b)));assert.equal(o.archive,p.archive);
		if(profile==="dotnet")
		{
			checkManagedPackageTrace(profile,c,p,null,o.callers);assert.equal(c.checks,o.checks);
			assert.equal(c.observations[0].closure.interpreterSha256,tools.dotnet);assert.equal(tools.sdk,"8.0.424");
		}else
		{
			assert.deepEqual(c.observations.map(x=>x.strict),calls.map(b=>sha256(strictFinPhp(b))));
			checkComposerInstallations(c,p.composer,tools.php);checkEnvelopeLibraries(o,p.composer,packages.nuget,tools);
		}
		observations[profile]=o;
	}
	return observations;
}
/**
 * Open the Envelope package set and authenticate its original model.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param modelBytes - Original serialized binding model.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inputs - Pinned source files and tool inputs.
 * @param dependency - Required downstream dependency for the application.
 */
export async function openEnvelopeHandoff(handoff,modelBytes,route,inputs,dependency)
{
	const name="package-set-receipt.json",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});
	const model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr),tree=envelopePins.trees[route],contract=envelopeModel(model,route);
	assert.equal(reviewedContractDifference(inputs.review,model.bindingIr),null);
	assert.deepEqual([binding,tree,tree],[model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256]);
	assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
	if(route==="reviewed-ir")assert.deepEqual([model.sourceIdentity.reviewedBindingIr.source,model.sourceIdentity.reviewedBindingIr.sourceSha256],[canonicalJson(inputs.review),envelopePins.review]);
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(envelopeTargets).sort());
	assert.deepEqual(await nativeArtifactPaths(handoff),[name,name+".sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
	const packages={},archives={};
	for(const p of receipt.packages)
	{
		const t=p.target;assert.equal(p.artifacts.length,1);archives[t]=p.artifacts;
		if(t==="nuget")packages.nuget=await inspectNugetEntry(handoff,p,{binding},modelBytes,envelopeTargets.nuget);
		else
		{
			const composer=await inspectComposerPackageEntry(handoff,p,result.receiptSha256,envelopeTargets[t],modelBytes,inputs.load,dependency,"LeanRecursive");
			packages[t]={archive: composer.artifact.sha256,runtime: composer.runtime,composer};
		}
		assert.equal(packages[t].archive,p.artifacts[0].sha256);
	}
	assert.equal(packages.nuget.runtime,packages["php-native"].runtime);
	return {receipt,packages,release: {sourceTree: tree,binding,model: sha256(modelBytes),receipt: result.receiptSha256,archives,contract}};
}
/**
 * Compare both isolated Envelope builds with the producer log.
 *
 * @param group - Package group under review.
 * @param logged - Comparison retained in the original job log.
 * @param verified - Independently verified build records.
 */
export function compareEnvelopePasses(group,logged,verified)
{
	assert.equal(verified.length,2);assert.equal(logged.length,2);assert.equal(group.trials.length,2);
	for(const [i,{trial,observations}] of verified.entries())
	{
		assert.equal(trial.pass,["first","second"][i]);assert.equal(trial.route,group.route);
		const semantic=hash({release: trial.release,observations});assert.equal(semantic,logged[i]);
		assert.deepEqual(group.trials[i],{semantic,original: hash(trial)});
	}
	assert.deepEqual(verified[0].trial.release,verified[1].trial.release);assert.deepEqual(verified[0].observations,verified[1].observations);
	assert.notEqual(group.trials[0].original,group.trials[1].original);
}
