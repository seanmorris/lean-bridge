/** @file Count only exact ownership packages installed independently across both author routes and API variants. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedOwnedShapeKeys} from "./candidate-owned-installed-cells.mjs";
import {ownedMavenPositions} from "./candidate-owned-maven-positions.mjs";
import {checkOwnedMavenInstalls} from "./repaired-owned-maven-installs.mjs";
import {repairedManagedOwnedVerifier} from "./candidate-managed-owned-origin.mjs";
import {managedOwnerRoots} from "./repaired-managed-owner-builds.mjs";
import {checkOwnedNugetInstalls} from "./repaired-managed-owned-nuget-installs.mjs";
import {checkOwnedComposerInstalls} from "./repaired-managed-owned-composer-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
const lanes={
	jvm: {check: checkOwnedMavenInstalls,build: "2fc82da59c0b256808660c10edf7250571e457683d85f8d5678972b817f8b9a9",control: "e5f2177037f00447ea6e6dbbd307cc5342e815a5868756d7841ce9ab0c3dbe85",run: 49042264206,job: 150851243255,log: "4d18ae90ddda140e0590c912dce88b4a2136cdc5308ca6b783ba29273998c0b7"}
	, dotnet: {check: checkOwnedNugetInstalls,build: "9b9024b270fe3003778e2e3fff9b06e3a9715f435300c480653ff77fb44bde40",control: "51ae1b8de923f2103dc2ede71252e52a938c8b70e938289df04afca894852d52",run: 49016462448,job: 150767670913,log: "cd1b4e437f1b414187d33c0a4616299e605e6b4aaff93d6d158f735c34ebf4dd"}
	, php: {check: checkOwnedComposerInstalls,build: "b7aacc6478f8b0362121e1e77d5bde7d9179d933b9b84606977a5bf6ebb4ebe7",control: "a28aa43d8eaed5cf34f51b3aa68ad26df839dbb825c17229788e37a5a2024774",run: 49019043863,job: 150775996978,log: "fab79c90f81392d177e37251998c3f33e9d44245afb6409f3f3882b9b11baa1f"}
};
/**
 * Authenticate the builds separately from the ordinary public installations and their expected results.
 *
 * @param group - Select the real managed runtime and package manager.
 * @param earlier - Earlier immutable hosted release.
 * @param control - Raw independent installations of that release.
 * @param builds - Repaired hosted builds and their trial inspections.
 * @param fresh - Actual independent installations of the repaired archives.
 * @param existing - Previously qualified cases.
 */
export function repairedManagedOwnedPositions(group,earlier,control,builds,fresh,existing)
{
	assert.ok(Object.hasOwn(lanes,group));const lane=lanes[group];assert.equal(sha256(builds),lane.build);assert.equal(sha256(control),lane.control);
	const old=JSON.parse(earlier),r=JSON.parse(builds),c=JSON.parse(control),actual=JSON.parse(fresh);
	lane.check(earlier,c,false);lane.check(builds,actual,true);
	assert.deepEqual([r.scope,r.candidate,r.verifier,r.group,r.hosted.run,r.hosted.job,r.hosted.attempt,r.log],
		["repaired-managed-owned-checked-records",workshopPackageProduct,repairedManagedOwnedVerifier,group,lane.run,lane.job,1,lane.log]);
	const passes=[r.routes,r.routes];assert.deepEqual(r.builds,passes.map(hash));managedOwnerRoots(group,passes,r.captures);
	assert.equal(hash({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,group: r.group,builds: passes,captures: r.captures}),r.comparison);
	assert.deepEqual(r.routes,old.routes);assert.deepEqual(r.sites.rows,old.sites.rows);
	const select=row=>group==="jvm"?ownedMavenPositions(row,row.candidate):managedOwnedShapeKeys(group,row,row.candidate);
	const positions=select(r);assert.deepEqual(positions,select(old));
	for(const [i,v] of actual.installs.entries())
	{
		assert.notEqual(v.upload,c.installs[i].upload);
		if(group==="jvm")
		{assert.deepEqual(v.clients,c.installs[i].clients);continue;}
		if(group==="php")
		{assert.deepEqual(v.trace,c.installs[i].trace);continue;}
		// Compiling the C# application in a fresh project can change the debug paths; each deployment was
		// hashed before and after moving it. All package-supplied bytes and both public outputs must match.
		const {deployed: first,...a}=v.trace,{deployed: second,...b}=c.installs[i].trace;
		for(const d of [first,second])assert.match(d,/^[a-f0-9]{64}$/u);
		assert.deepEqual(a,b);
	}
	assert.equal(new Set(positions).size,20);for(const k of positions)assert.ok(!existing.has(k),k);return positions;
}
export const repairedManagedNugetPositions=repairedManagedOwnedPositions.bind(null,"dotnet");
