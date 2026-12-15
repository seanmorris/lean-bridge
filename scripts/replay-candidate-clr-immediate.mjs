/** @file Replay both CLR Dials builds and compare their installed iterator clients. */
import assert from "node:assert/strict";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {replayDials} from "./lib/candidate-dials-trial-replay.mjs";
import {clrDialsTree,clrDialsInputs,installClrDials} from "./lib/candidate-clr-immediate-install.mjs";
import {clrDialsProducer,readClrDialsPackage,checkClrDialsInstall} from "./lib/candidate-clr-dials-archive.mjs";
const repair=process.argv[4]==="--repair";
const producer=repair?{verifier: "d84f4241b6b04b4ba3653485ebce33f13a347dec",run: 49193651278,job: 151334438597}:clrDialsProducer;
const spec={
	verifier: producer.verifier
	, groups: dialsRoutes
	, workflow: "candidate-clr-immediate.yml"
	, tag: repair?"ci/vo1224-repaired-clr-immediate/":"ci/vo1224-clr-immediate/"
	, title: "Install the exact NuGet release and exercise C# synchronous iterators"
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Verify the isolated SDK before building either package"
		, "Install the pinned Lean and .NET toolchains"
		, "Check the NuGet iterator boundaries"
		, "Build both author routes twice and execute C# with a runtime-only host"
		, ...dialsRoutes.map(r=>"Retain "+r+" NuGet packages and C# observations")]
	, start: "clean NuGet Dials build and SDK-free C# applications"
	, finish: "Verified NuGet Dials groups: "
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["clr-immediate-"+r+"-",192]]))};
await replayDials({
	target: "nuget"
	, treePin: clrDialsTree
	, sourcesPin: clrDialsInputs
	, producer
	, repair
	, scope: "installed-dotnet-synchronous-iterators"
	, title: "NuGet Dials"
	, spec
	, readArchive: readClrDialsPackage
	, packageFields: a=>({package: a.package}),install: installClrDials
	, /**
	 * Check the relocated CLR iterator results against the original calls.
	 *
	 * @param i - Installed application results.
	 * @param crates - Extracted CLR package contents.
	 * @param inputs - Original Dials clients.
	 */
	check(i,crates,inputs){
		if(!repair)return checkClrDialsInstall(i,crates,inputs);
		const {relocated,...first}=i;checkClrDialsInstall(first,crates,inputs);
		assert.deepEqual(relocated,Object.fromEntries(Object.entries(first.observations).map(([k,o])=>[k,o.runs])));
	}
	, /**
	 * Check independent CLR artifacts against their shared runtime or provider.
	 *
	 * @param a - First Dials build.
	 * @param b - Second Dials build.
	 */
	compareBuilds(a,b){
		assert.notEqual(a.package.artifacts[0].sha256,b.package.artifacts[0].sha256);assert.equal(a.package.runtimeIdentity,b.package.runtimeIdentity);
		for(const k of ["original","boundary"])
		{assert.deepEqual(a.install.observations[k].runs,b.install.observations[k].runs);assert.deepEqual(a.install.observations[k].sources,b.install.observations[k].sources);}
	}
	, /**
	 * Require identical observations from the two installations.
	 *
	 * @param a - First installation.
	 * @param b - Second installation.
	 */
	compareInstalled(a,b){assert.deepEqual(a,b);}
});
