/** @file The immutable scalar Fin package, its original PHP caller, and a separate cross-language boundary client. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinInputs,readDirectFinScript} from "./candidate-direct-fin.mjs";
import {portableFinReview,portableFinOutput} from "./candidate-direct-fin-portable.mjs";

const host="php-native",hash=v=>sha256(canonicalJson(v));
export const phpFinHosts={[host]: {target: host,checks: 2028}};
export const phpFinSettings={c: {name: "native-fin",version: "1.0.0"},[host]: {name: "lean-bridge-fixtures/native-fin",version: "1.0.0"}};
export const phpFinOriginal="1783e3d8fb8d8e28df55b0abb371fc93977adb16e16af5d2774ef84a3d8e102c",phpFinBoundary="faf60f6ba420f1f0b1b932198a7c5eba1f7acee787384fd9c4c14a2c27e32b87";
export const phpFinTrees={"ordinary-source": "4ecbe764f9f3daac05acd98ff0982a78068d15ad1bced29f22949938322434e5","reviewed-ir": "fafe074caebc0ec3007a30aa1f7991f59e977e73f52fc7e2ddf2d73ddb4c9ed4"};
export const phpFinSources="23507f39d233fc2d5aed0210fddf92f127ed87ea0a37efe96272b817f0630a6f";
export const repairedPhpFinSources="eb024d4fe18d74eeefbbb9b30abbdd33e5f3f38ecec7a6937054d9d85cbd39b0";
/**
 * Decode only the one escape used in this immutable test literal; never evaluate a test module.
 *
 * @param source - Original source or archive input.
 */
export function readPhpFinCaller(source)
{
	return readDirectFinScript("php",source,phpFinOriginal);
}
/**
 * Select strict PHP typing for the Fin boundary checks.
 *
 * @param bytes - Original archive or receipt bytes.
 */
export function strictFinPhp(bytes)
{
	const weak="declare(strict_types=0);",source=bytes.toString();assert.equal(source.split(weak).length,2);return Buffer.from(source.replace(weak,"declare(strict_types=1);"));
}
/**
 * Collect the Fin project and client identities for this product.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function phpDirectFinInputs(checkout,repair=false)
{
	const {load,sources}=await directFinInputs(checkout,repair),{reviewedScalarHostIr}=await load("tests/helpers/reviewed-scalar-host-fixture.mjs");
	const review=reviewedScalarHostIr();assert.equal(hash(review),portableFinReview);checkDirectFinDeclarations(review);
	const paths=["tests/php-fin.test.mjs","tests/helpers/reviewed-scalar-host-fixture.mjs","tests/helpers/brick-math.mjs","src/backends/php/brick-math.mjs","tests/helpers/fin-container-edge-php-closure.mjs","tests/helpers/fin-container-edge-closure.mjs","tests/helpers/closed-package-zip.mjs"];
	for(const p of paths)
	{const bytes=await readFile(join(checkout,p));assert.deepEqual(bytes,execFileSync("git",["show","HEAD:"+p],{cwd: checkout}));sources[p]=sha256(bytes);}
	const original=readPhpFinCaller(await readFile(join(checkout,paths[0]),"utf8")),boundary=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds.php",import.meta.url));
	assert.equal(sha256(boundary),phpFinBoundary);return {sources,load,review,client: {[host]: original},bounds: {[host]: boundary}};
}
/**
 * Require both source programs to run in weak and strict PHP before and after relocation.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 */
export function phpDirectFinObserved(profile,client)
{
	assert.equal(profile,host);assert.equal(client.checks,2028);assert.deepEqual(client.observations.map(o=>[o.id,o.source]),[["original",phpFinOriginal],["boundary",phpFinBoundary]]);
	const outputs=client.observations.map(({id,cold,relocated})=>{
		const expected=id==="original"?"php-fin-ok:2028\n":portableFinOutput;assert.deepEqual(cold,{weak: expected,strict: expected});assert.deepEqual(relocated,cold);return [cold,relocated];
	});return {archive: client.archive,checks: client.checks,outputs};
}
