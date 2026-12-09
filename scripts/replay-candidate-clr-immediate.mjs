import assert from "node:assert/strict";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {replayDials} from "./lib/candidate-dials-trial-replay.mjs";
import {clrDialsTree,clrDialsInputs,installClrDials} from "./lib/candidate-clr-immediate-install.mjs";
import {clrDialsProducer,readClrDialsPackage,checkClrDialsInstall} from "./lib/candidate-clr-dials-archive.mjs";
const spec={verifier:clrDialsProducer.verifier,groups:dialsRoutes,workflow:"candidate-clr-immediate.yml",tag:"ci/vo1224-clr-immediate/",
	title:"Install the exact NuGet release and exercise C# synchronous iterators",
	steps:["Check out the verifier","Check out the immutable candidate","Verify the isolated SDK before building either package","Install the pinned Lean and .NET toolchains",
		"Check the NuGet iterator boundaries","Build both author routes twice and execute C# with a runtime-only host",...dialsRoutes.map(r=>"Retain "+r+" NuGet packages and C# observations")],
	start:"clean NuGet Dials build and SDK-free C# applications",finish:"Verified NuGet Dials groups: ",
	uploads:Object.fromEntries(dialsRoutes.map(r=>[r,["clr-immediate-"+r+"-",192]]))};
await replayDials({target:"nuget",treePin:clrDialsTree,sourcesPin:clrDialsInputs,producer:clrDialsProducer,
	scope:"installed-dotnet-synchronous-iterators",title:"NuGet Dials",spec,readArchive:readClrDialsPackage,
	packageFields:a=>({package:a.package}),check:checkClrDialsInstall,install:installClrDials,
	compareBuilds(a,b){
		assert.notEqual(a.package.artifacts[0].sha256,b.package.artifacts[0].sha256);assert.equal(a.package.runtimeIdentity,b.package.runtimeIdentity);
		for(const k of ["original","boundary"]){assert.deepEqual(a.install.observations[k].runs,b.install.observations[k].runs);assert.deepEqual(a.install.observations[k].sources,b.install.observations[k].sources);}
	},compareInstalled(a,b){assert.deepEqual(a,b);}
});
