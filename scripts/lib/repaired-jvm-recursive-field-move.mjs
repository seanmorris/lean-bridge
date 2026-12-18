/** @file Move an already installed Recursive caller and its JRE; replay with no feed, JDK or sources. */
import assert from "node:assert/strict";
import {readFile,readdir,rename} from "node:fs/promises";
import {basename,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {jvmRun} from "../../tests/helpers/type-corpus-jvm-tools.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";

/**
 * Runtime emits positive and dynamic failure checks; compile refusals belong to the preceding compiler step.
 *
 * @param observation - Libraries observed by the deployed application.
 * @param seen - Previously encountered identities used to reject reuse.
 * @param app - Downstream application directory.
 */
export function checkMovedFieldObservation(observation,seen,app)
{
	const results=observation.results.filter(v=>v.status!=="rejected-at-compile-time");
	assert.deepEqual(results.map(v=>v.id),["envelope/depth-0","envelope/depth-12","envelope/cycle"]);
	assert.equal(observation.results.length,4);
	assert.notEqual(observation.apiLocation,join(app,"package.jar"));
	assert.deepEqual(seen,{...observation,results,apiLocation: join(app,"package.jar")});
}

/**
 * Run the recursive JVM field consumer in a separate directory.
 *
 * @param isolated - Directory for the relocated application.
 * @param profile - Selected host and toolchain profile.
 * @param fresh - JVM application and observation from the fresh installation.
 */
export async function moveRecursiveJvmField(isolated,profile,fresh)
{
	assert.ok(["java","kotlin"].includes(profile));
	const root=join(isolated,"client",profile),app=join(isolated,"application"),runtime=join(isolated,"jre");
	assert.deepEqual(await readdir(isolated),["client"]);
	assert.deepEqual((await readdir(root)).sort(),["relocated","runtime-only"]);
	await rename(join(root,"relocated"),app);await rename(join(root,"runtime-only"),runtime);assert.deepEqual(await readdir(root),[]);
	const {jvm,observation}=fresh,env={HOME: isolated,PATH: "/unavailable",LC_ALL: "C.UTF-8",JAVA_HOME: runtime,LEAN_NUM_THREADS: "1"};
	const java=join(runtime,"bin/java"),check=async()=>{
		const paths=await nativeArtifactPaths(app);assert.deepEqual(paths,Object.keys(jvm.deployment).sort());
		for(const p of paths)
		{const b=await readFile(join(app,p));assert.deepEqual({bytes: b.length,sha256: sha256(b)},jvm.deployment[p]);}
		assert.deepEqual(await readdir(join(app,"native-temp")),[]);
	};
	await check();assert.ok(!(await readdir(join(runtime,"bin"))).includes("javac"));
	const modules=(await jvmRun(java,["--list-modules"],app,env)).stdout.trim().split("\n");
	assert.deepEqual(modules,["java.base@22.0.2"]);
	const cp=["classes","package.jar",...Object.keys(callbackJvmLibraries).map(p=>"dependencies/"+basename(p))];
	const {stdout,stderr}=await jvmRun(java,["-XX:ActiveProcessorCount=1","-Xmx192m","--enable-native-access=ALL-UNNAMED","-Djava.io.tmpdir="+join(app,"native-temp"),"-cp",cp.join(":"),profile==="java"?"Consumer":"ConsumerKt"],app,env);
	assert.equal(stderr,"");const seen=JSON.parse(stdout);checkMovedFieldObservation(observation,seen,app);await check();
	return {modules,archive: jvm.archiveSha256,pom: jvm.pomSha256,source: jvm.consumerSourceSha256,location: "application/package.jar",results: seen.results,libraries: seen.nativeLibraries};
}
