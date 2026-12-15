/** @file Original Java, Kotlin and C# callers of the native Fin fixture and their independent boundary transcript. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinInputs} from "./candidate-direct-fin.mjs";
import {portableFinReview,portableFinOutput} from "./candidate-direct-fin-portable.mjs";

export const managedFinHosts={
	java: {target: "maven",ext: "java",checks: 2023,source: "3dce1114c690c84cb6d313fd973b66d27e5a910e677ef94fa829464f53598c14",boundary: "970319f1ee0621da915cbf9c7f1214cd96bc82c6567ae5e4696012a34830001a"}
	, kotlin: {target: "maven",ext: "kt",checks: 2022,source: "0da35207cc3d54eda693c509a88cbfdeb69d5e1ad3d7ca5eb1c0be64d9040368",boundary: "bbeb542beb470b3f8eaecabf1acd85c14e06f52440edd25e04630999e8a4c106"}
	, dotnet: {target: "nuget",ext: "cs",checks: 2022,source: "458bc71a4a12a0f68c930113be8df89764fab78d33c4017b1568fa766278ef76",boundary: "bcaf83382bf4fc5b64f5f5f92a3dde31d2c9cdba4eadbdb4d40bc7fec1555369"}
};
export const managedFinSettings={maven: {name: "org.leanbridge:native-fin",version: "1.0.0"},nuget: {name: "native-fin",version: "1.0.0"}};
export const managedFinTrees={"ordinary-source": "413df53f7fc5c974dcdc7084db1354c48cff7f2dd03c28315d3c4e02e21f2c44","reviewed-ir": "1f7fd2af6c04094c863786089721f9bd003994c121949adb03dece671d3d4fff"};
export const managedFinSources="ee88f08ab14ebb0e1f9a3a63d4d98867f6cc1f617876d712e7d34832f6b48f81";
export const repairedManagedFinSources="cc70cd7182dc98c0a9126cff280e781c49663ce944ed938dd1d466ea38511a6e";
/**
 * Extract public Fin results for the selected client.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 */
export function managedFinObserved(profile,client)
{
	const expected=managedFinHosts[profile];assert.ok(expected);assert.equal(client.checks,expected.checks);
	assert.deepEqual(client.observations.map(x=>[x.id,x.source]),[["original",expected.source],["boundary",expected.boundary]]);
	const outputs=client.observations.map(o=>[o.original,o.relocated]);checkManagedFinResults(profile,outputs);
	return {archive: client.archive,checks: client.checks,outputs};
}
/**
 * Verify the accepted values and rejected boundaries for Fin.
 *
 * @param profile - Selected host and toolchain profile.
 * @param observations - Captured public client results.
 */
export function checkManagedFinResults(profile,observations)
{
	assert.ok(Object.hasOwn(managedFinHosts,profile));const checks=managedFinHosts[profile].checks,stdout=profile+"-fin-ok:"+checks+"\n";
	assert.deepEqual(observations,[[stdout,stdout],[portableFinOutput,portableFinOutput]]);return checks;
}
/**
 * Read managed Fin project and application inputs for this release.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function managedFinInputs(checkout,repair=false)
{
	const {load,sources}=await directFinInputs(checkout,repair),{reviewedScalarHostIr}=await load("tests/helpers/reviewed-scalar-host-fixture.mjs");
	const review=reviewedScalarHostIr();checkDirectFinDeclarations(review);assert.equal(sha256(canonicalJson(review)),portableFinReview);
	const client={},bounds={};for(const [host,v] of Object.entries(managedFinHosts))
	{
		const p="tests/"+(host==="dotnet"?"dotnet":"jvm")+"-fin.test.mjs",text=await readFile(join(checkout,p),"utf8");sources[p]=sha256(text);
		const head="const "+host+"FinConsumer = () => `",parts=text.split(head);assert.equal(parts.length,2);
		const end=parts[1].indexOf("\n`;");assert.ok(end>0);client[host]=Buffer.from(parts[1].slice(0,end+1));assert.equal(sha256(client[host]),v.source);
		bounds[host]=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds."+v.ext,import.meta.url));assert.equal(sha256(bounds[host]),v.boundary);
	}
	for(const p of ["tests/helpers/reviewed-scalar-host-fixture.mjs","tests/helpers/jvm-maven-installed.mjs","tests/helpers/fin-container-edge-jvm-closure.mjs","tests/helpers/fin-container-edge-dotnet-closure.mjs","tests/fixtures/jvm-sync-io/settings.xml","tests/fixtures/jvm-sync-io/prerequisites.xml"])
		sources[p]=sha256(await readFile(join(checkout,p)));
	return {load,sources,review,client,bounds};
}
