/** @file Replay both JVM Dials builds and compare their installed iterator clients. */
import assert from "node:assert/strict";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {replayDials} from "./lib/candidate-dials-trial-replay.mjs";
import {jvmDialsTree,jvmDialsInputs,installJvmDials} from "./lib/candidate-jvm-immediate-install.mjs";
import {jvmDialsProducer,readJvmDialsJar,checkJvmDialsInstall} from "./lib/candidate-jvm-dials-archive.mjs";
const repair=process.argv[4]==="--repair";
const producer=repair?{run: 49195447006,job: 151340191720,verifier: "eac9b9fed7619b1d4544a910d43c401c046c110e"}:jvmDialsProducer;
const spec={
	verifier: producer.verifier
	, groups: dialsRoutes
	, workflow: "candidate-jvm-immediate.yml"
	, tag: repair?"ci/vo1224-repaired-jvm-immediate/":"ci/vo1224-jvm-immediate/"
	, title: "Install the exact Dials Maven release and exercise Java and Kotlin synchronous iterators"
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Authenticate inputs and prepare Java, Kotlin and Lean"
		, "Verify all offline Maven prerequisites"
		, "Produce both Maven selections twice and run separate installed applications"
		, ...dialsRoutes.map(r=>"Retain "+r+" Dials JARs, POMs and observations")]
	, start: "clean Maven Dials build and separate Java and Kotlin applications"
	, finish: "Verified Maven Dials groups: "
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["jvm-immediate-"+r+"-",192]]))};
await replayDials({
	target: "maven"
	, treePin: jvmDialsTree
	, sourcesPin: jvmDialsInputs
	, producer
	, repair
	, scope: "installed-java-and-kotlin-synchronous-iterators"
	, title: "Maven Dials"
	, spec
	, readArchive: readJvmDialsJar
	, packageFields: a=>({package: a.package}),install: installJvmDials
	, /**
	 * Check JVM module isolation and relocated iterator observations.
	 *
	 * @param install - Installed JVM application results.
	 * @param archive - Original Maven package contents.
	 * @param inputs - Original Dials clients.
	 */
	check(install,archive,inputs){
		if(!repair)return checkJvmDialsInstall(install,archive,inputs);
		const {relocated,runtimeModules,...first}=install;checkJvmDialsInstall(first,archive,inputs);
		assert.deepEqual(runtimeModules,["java.base@22.0.2"]);assert.deepEqual(relocated,first.observations);
	}
	, /**
	 * Check independent JVM artifacts against their shared runtime or provider.
	 *
	 * @param a - First Dials build.
	 * @param b - Second Dials build.
	 */
	compareBuilds(a,b){const artifact=(s,ext)=>s.package.artifacts.find(v=>v.path.endsWith("."+ext)).sha256;
		assert.notEqual(artifact(a,"jar"),artifact(b,"jar"));assert.equal(artifact(a,"pom"),artifact(b,"pom"));assert.equal(a.package.runtimeIdentity,b.package.runtimeIdentity);
		assert.deepEqual(a.install.observations,b.install.observations);}
	, /**
	 * Require identical observations from the two installations.
	 *
	 * @param a - First installation.
	 * @param b - Second installation.
	 */
	compareInstalled(a,b){assert.deepEqual(a,b);}
});
