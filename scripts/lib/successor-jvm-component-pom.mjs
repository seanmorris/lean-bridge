/** @file Bind the installed program's component-only Maven project to the two runtime dependencies it resolved. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {mavenFeedRecordSha} from "./candidate-jvm-maven-prerequisites.mjs";

/**
 * Compare the installed project and its resolved files with the locked third-party feed.
 *
 * @param jvm - Actual offline Maven consumer report.
 * @param suite - Component selected by the trusted verifier.
 * @param pom - Original candidate's downstream POM.
 * @param closure - Verified relocated dependency files from packetRuntimeClosure.
 */
export function checkComponentOnlyMavenCaller(jvm,suite,pom,closure)
{
	assert.ok(["collections","aliases","variants"].includes(suite));
	const dependencies=/<dependencies>(.*?)<\/dependencies>/gu;
	assert.deepEqual([...pom.matchAll(dependencies)].map(m=>m[1]),["<dependency><groupId>org.leanbridge</groupId><artifactId>"+suite+"</artifactId><version>1.0.0</version></dependency>"]);
	assert.equal(jvm.projectSourceSha256,sha256(pom));
	assert.equal(sha256(canonicalJson(jvm.dependencies)),mavenFeedRecordSha);
	const libraries=["org/jetbrains/annotations/13.0/annotations-13.0.jar","org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar"];
	assert.deepEqual(jvm.resolvedDependencies.map(d=>d.mavenPath).sort(),libraries);
	assert.deepEqual(closure,Object.fromEntries(libraries.map(p=>["dependencies/"+p.split("/").at(-1),jvm.dependencies.files[p]])));
}
