import assert from "node:assert/strict";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {replayDials} from "./lib/candidate-dials-trial-replay.mjs";
import {jvmDialsTree,jvmDialsInputs,installJvmDials} from "./lib/candidate-jvm-immediate-install.mjs";
import {jvmDialsProducer,readJvmDialsJar,checkJvmDialsInstall} from "./lib/candidate-jvm-dials-archive.mjs";
const {verifier}=jvmDialsProducer;
const spec={verifier,groups:dialsRoutes,workflow:"candidate-jvm-immediate.yml",tag:"ci/vo1224-jvm-immediate/",title:"Install the exact Dials Maven release and exercise Java and Kotlin synchronous iterators",
	steps:["Check out the verifier","Check out the immutable candidate","Authenticate inputs and prepare Java, Kotlin and Lean","Verify all offline Maven prerequisites",
		"Produce both Maven selections twice and run separate installed applications",...dialsRoutes.map(r=>"Retain "+r+" Dials JARs, POMs and observations")],
	start:"clean Maven Dials build and separate Java and Kotlin applications",finish:"Verified Maven Dials groups: ",
	uploads:Object.fromEntries(dialsRoutes.map(r=>[r,["jvm-immediate-"+r+"-",192]]))};
await replayDials({target:"maven",treePin:jvmDialsTree,sourcesPin:jvmDialsInputs,producer:jvmDialsProducer,
	scope:"installed-java-and-kotlin-synchronous-iterators",title:"Maven Dials",spec,readArchive:readJvmDialsJar,
	packageFields:a=>({package:a.package}),check:checkJvmDialsInstall,install:installJvmDials,
	compareBuilds(a,b){const artifact=(s,ext)=>s.package.artifacts.find(v=>v.path.endsWith("."+ext)).sha256;
		assert.notEqual(artifact(a,"jar"),artifact(b,"jar"));assert.equal(artifact(a,"pom"),artifact(b,"pom"));assert.equal(a.package.runtimeIdentity,b.package.runtimeIdentity);
		assert.deepEqual(a.install.observations,b.install.observations);},
	compareInstalled(a,b){assert.deepEqual(a,b);}
});
