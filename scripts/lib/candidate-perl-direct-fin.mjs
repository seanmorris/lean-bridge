/** @file Bind the immutable CPAN source and exact public Fin results to every required ABI/install mode. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinInputs,readDirectFinScript} from "./candidate-direct-fin.mjs";
import {portableFinReview,portableFinOutput} from "./candidate-direct-fin-portable.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";

const hash=v=>sha256(canonicalJson(v)),moduleName="LeanBridge::NativeFin";
export const perlFinSettings={cpan: {module: moduleName,version: "1.000"}},perlFinHosts={perl: {target: "cpan"}};
export const perlFinOriginal="a939676bc4bd5d545079a56f70f2160be3b383375aec2471290e7c052f2e5f36",perlFinBoundary="797466bc4b09a271872a790e20e130d62b1cfa71822700f35a42882492abb183";
export const perlFinSources="9df882d2f142b3fb851322b520fcdccf5f1d3aad953d91184b4c2f84c2a22224";
export const repairedPerlFinSources="cd39a0c61249766d258bf361392bb4124ac96b2c0868399529900526a93ae020";
export const perlFinTrees={"ordinary-source": "be23fe76043d073f397e851b9d73eb525ed5c104f05c49bf79ffbeba7e5eed1c","reviewed-ir": "e5f00f8e5a4107fe77b7d044fa875e959976d2809c2cae45dba05abab7f04666"};
export const perlFinOutput="perl-fin-ok:2024\n";
/**
 * Read the original Fin client and CPAN release inputs.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function perlDirectFinInputs(checkout,repair=false)
{
	const {load,sources}=await directFinInputs(checkout,repair),{reviewedScalarHostIr}=await load("tests/helpers/reviewed-scalar-host-fixture.mjs");
	const review=reviewedScalarHostIr();assert.equal(hash(review),portableFinReview);checkDirectFinDeclarations(review);
	const paths=["tests/perl-fin.test.mjs","tests/helpers/reviewed-scalar-host-fixture.mjs","tests/helpers/checked-record-perl-install.mjs","tests/helpers/perl-relocated-consumer.mjs","scripts/build-perl-toolchains.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs"];
	for(const p of paths)sources[p]=sha256(await readFile(join(checkout,p)));
	assert.equal(hash(sources),repair?repairedPerlFinSources:perlFinSources);
	const original=readDirectFinScript("perl",await readFile(join(checkout,paths[0]),"utf8"),perlFinOriginal),boundary=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds.pl",import.meta.url));
	assert.equal(sha256(boundary),perlFinBoundary);return {sources,load,review,client: {perl: original},bounds: {perl: boundary}};
}
/**
 * Preserve both separately installable distributions; a map keyed only by target would lose one archive.
 *
 * @param packages - Packages supplied to the installed application.
 */
export function perlFinArchives(packages)
{
	assert.deepEqual(packages.map(p=>p.role).sort(),["component","runtime"]);
	for(const p of packages)
	{assert.equal(p.target,"cpan");assert.equal(p.artifacts.length,1);}
	return Object.fromEntries(packages.map(p=>[p.role,p.artifacts[0]]));
}
/**
 * Check Fin observations across the selected Perl interpreters.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 * @param configurations - Perl interpreter configurations under test.
 */
export function perlDirectFinObserved(profile,client,configurations=perlProofConfigs)
{
	assert.equal(profile,"perl");
	assert.ok(configurations.length&&configurations.every(c=>perlProofConfigs.includes(c))&&new Set(configurations).size===configurations.length);
	assert.deepEqual(client.installs.map(i=>[i.configuration,i.mode]),configurations.flatMap(c=>perlProofModes.map(m=>[c,m])));
	const observations=client.installs.map(row=>{
		assert.deepEqual([row.caller,row.probe,row.checks],[perlFinOriginal,perlFinBoundary,2024]);
		assert.deepEqual(row.cold,[perlFinOutput,portableFinOutput]);assert.deepEqual(row.relocated,row.cold);
		assert.deepEqual([row.traces.component.archive,row.traces.runtime.archive],[client.component,client.runtime]);
		for(const r of ["component","runtime"])assert.equal(row.traces[r].operation,row.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
		return {configuration: row.configuration,mode: row.mode,checks: row.checks,cold: row.cold,relocated: row.relocated};
	});
	return {component: client.component,runtime: client.runtime,observations};
}
