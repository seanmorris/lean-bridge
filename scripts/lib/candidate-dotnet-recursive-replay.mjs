/** @file Authenticate the selected NuGet build and match compiler diagnostics to the original C# programs. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {nugetRecursiveRoutes} from "./candidate-dotnet-recursive.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const recursiveNugetOrigin={verifier: "d3eb019da3281e9f44bf622bfd8c89e7ce4d3a0b",run: 48241332170,job: 148088858380};
export const repairedRecursiveNugetOrigin={verifier: "716de5963abe80a60b5ca8d4a8f6617e4f578669",run: 49049728309,job: 150875617735};
export const recursiveNugetInputDigest="efe0589871419a0a5658c169f283ce62d34efd606c676bfb6ea5572f5f3814e0";
/**
 * Select the recursive NuGet upload for an author route.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param repair - Select the repaired product instead of the original control.
 */
export const recursiveNugetUpload=(route,repair=false)=>"nuget-recursive-"+route+"-"+(repair?workshopPackageProduct:corpusCandidate)+"-"+(repair?repairedRecursiveNugetOrigin:recursiveNugetOrigin).verifier;

/**
 * Authenticate the recursive NuGet run and its retained upload.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 * @param a - Archive metadata for the selected upload.
 * @param events - Ordered events from the hosted job.
 * @param repair - Select the repaired product instead of the original control.
 */
export function checkRecursiveNugetOrigin(route,run,job,a,events,repair=false)
{
	assert.ok(nugetRecursiveRoutes.includes(route));
	const suite="nuget-recursive-"+route,execution="Build both author routes twice and execute the original installed C# consumers";
	const lane={...repair?repairedRecursiveNugetOrigin:recursiveNugetOrigin
		, host: "nuget"
		, only: suite
		, artifactPrefix: ""
		, tag: repair?"repaired-dotnet-recursive":"dotnet-recursive"
		, ...repair?{artifactProduct: workshopPackageProduct}:{}
		, workflow: "candidate-dotnet-recursive.yml"
		, title: "Installed NuGet recursive and nested alias callbacks"
		, requireSuccess: true
		, maxMiB: 128
		, setup: ["Check out the verifier","Check out the immutable candidate","Verify the isolated SDK before building either package","Install the pinned Lean and .NET toolchains","Check the recursive and alias controls"]
		, execution
		, uploadStep: "Retain "+route+" package and original NuGet reports"};
	checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	const ordered=[...lane.setup,execution,lane.uploadStep].map(n=>job.steps.find(s=>s.name===n).number);
	assert.ok(ordered.every((n,i)=>Number.isInteger(n)&&(!i||ordered[i-1]<n)));
}

/**
 * Compare the producer log with the recorded recursive trials.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param events - Ordered events from the hosted job.
 * @param trials - Completed producer trials for this release.
 * @param comparison - Digest of the verified comparison.
 * @param tools - Recorded toolchain and executable identities.
 */
export function checkRecursiveNugetEvents(route,events,trials,comparison,tools)
{
	assert.ok(nugetRecursiveRoutes.includes(route));assert.equal(trials.length,2);
	for(const d of [...trials,comparison,tools.dotnet])assert.match(d,/^[0-9a-f]{64}$/u);
	assert.notEqual(trials[0],trials[1]);assert.equal(tools.sdk,"8.0.424");
	assert.equal(events.filter(e=>e.startsWith(tools.dotnet+"  /")&&e.endsWith("/vo1224-recursive-dotnet/dotnet")).length,1);
	const keep=[route+"/first recursive NuGet trial ",route+"/second recursive NuGet trial ",route+" recursive NuGet comparison "];
	assert.deepEqual(events.filter(s=>keep.some(p=>s.startsWith(p))),keep.map((p,i)=>p+[...trials,comparison][i]));
}

/**
 * Reconstruct all ten negative translation units, not just their labels or a count.
 *
 * @param source - Original source or archive input.
 */
export function recursiveNugetNegativeSources(source)
{
	const cases=[...source.matchAll(/\['([\w-]+)', '([^'\n]+)', \[('CS\d+'(?:, 'CS\d+')*)\]\]/gu)];
	assert.equal(cases.length,10);assert.equal(new Set(cases.map(c=>c[1])).size,10);
	return cases.map(([,name,statement,codes])=>({
		name,codes: [...codes.matchAll(/CS\d+/gu)].map(m=>m[0])
		, sourceSha256: sha256("using LeanBridge.Structured; static class Invalid { static void Test() { "+statement+" } }\n")}));
}
/**
 * Check reported compiler refusals against the expected sources and assembly.
 *
 * @param source - Original source or archive input.
 * @param reported - Compiler refusals recorded by the client.
 * @param assembly - Published assembly used for the negative compilations.
 */
export function checkRecursiveNugetNegatives(source,reported,assembly)
{
	assert.deepEqual(reported.rejected,recursiveNugetNegativeSources(source));
	assert.deepEqual([reported.sdk,reported.namedArgumentsCompile,reported.assemblySha256],["8.0.424",true,assembly]);
}
