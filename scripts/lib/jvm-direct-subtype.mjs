/** @file Pinned authors and separate Java and Kotlin applications for the direct structural Subtype parameter. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkSubtypePair,subtypeInputs} from "./candidate-direct-subtype.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
export const scalarHosts={java: {target: "maven",caller: "java.java",boundary: "Boundary.java"},kotlin: {target: "maven",caller: "kotlin.kt",boundary: "Boundary.kt"}};
export const scalarSettings={maven: {name: "org.leanbridge:structuralsubtypes",version: "1.0.0"}};
export const scalarTrees={"ordinary-source": "9422a32b806c8cd14d7c6efa83fe9c6296700fdc20365c6cee2d089e3c89d029","reviewed-ir": "1f1ccfd6973e1919a5aaee922a169ccc36542add02b854fe9eb5c7c35d202bf4"};
/**
 * Identify the expected scalar source set for this product.
 *
 * @param product - Immutable product revision under test.
 */
export const scalarSourceHash=product=>{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	return product===corpusCandidate?"ac6bea45876dc0f599215adacf2fa9eb55de65e580fa1177fc7821ba325f3b1c":"1aa3ca856747c63560477f4152f9ac16cf6b7af5d3a02e46a0edde2f4ac3644f";
};
/**
 * Read the scalar project and its stock consumer sources.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function scalarInputs(cwd,product)
{
	const i=await subtypeInputs(cwd,scalarHosts,["structural-subtype-jvm-fixture","fin-container-edge-jvm-closure","jvm-maven-installed"],product);
	assert.equal(sha256(canonicalJson(i.sources)),scalarSourceHash(product));return i;
}
/**
 * Check the scalar results for the selected host.
 *
 * @param host - Downstream language or runtime profile.
 * @param client - Downstream application under test.
 */
export function scalarObserved(host,client)
{
	assert.ok(Object.hasOwn(scalarHosts,host));const component="org/leanbridge/structuralsubtypes/1.0.0/structuralsubtypes-1.0.0.jar";
	assert.match(client.archive,/^[a-f0-9]{64}$/u);assert.match(client.resolution.pom,/^[a-f0-9]{64}$/u);
	assert.deepEqual(client.resolution.resolved,{[component]: client.archive,...callbackJvmLibraries});
	assert.deepEqual(client.observations.map(o=>o.id),["original","boundary"]);
	const callers=client.observations.map(o=>o.source),outputs=client.observations.map(o=>[o.original,o.relocated]);
	for(const c of callers)assert.match(c,/^[a-f0-9]{64}$/u);assert.notEqual(...callers);
	assert.equal(client.checks,checkSubtypePair(outputs));return {archive: client.archive,resolution: client.resolution,callers,outputs,checks: client.checks};
}
