/** @file Count only exact ownership packages installed independently across both author routes and API variants. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedOwnedShapeKeys} from "./candidate-owned-installed-cells.mjs";
import {repairedManagedOwnedVerifier} from "./candidate-managed-owned-origin.mjs";
import {managedOwnerRoots} from "./repaired-managed-owner-builds.mjs";
import {checkOwnedNugetInstalls} from "./repaired-managed-owned-nuget-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Authenticate the builds separately from the ordinary public installations and their expected results.
 *
 * @param earlier - Earlier immutable hosted release.
 * @param control - Raw independent installations of that release.
 * @param builds - Repaired hosted builds and their trial inspections.
 * @param fresh - Actual independent installations of the repaired archives.
 * @param existing - Previously qualified cases.
 */
export function repairedManagedNugetPositions(earlier,control,builds,fresh,existing)
{
	assert.equal(sha256(builds),"9b9024b270fe3003778e2e3fff9b06e3a9715f435300c480653ff77fb44bde40");
	assert.equal(sha256(control),"51ae1b8de923f2103dc2ede71252e52a938c8b70e938289df04afca894852d52");
	const old=JSON.parse(earlier),r=JSON.parse(builds),c=JSON.parse(control),actual=JSON.parse(fresh);
	checkOwnedNugetInstalls(earlier,c,false);checkOwnedNugetInstalls(builds,actual,true);
	assert.deepEqual([r.scope,r.candidate,r.verifier,r.group,r.hosted.run,r.hosted.job,r.hosted.attempt,r.log],
		["repaired-managed-owned-checked-records",workshopPackageProduct,repairedManagedOwnedVerifier,"dotnet",49016462448,150767670913,1,"cd1b4e437f1b414187d33c0a4616299e605e6b4aaff93d6d158f735c34ebf4dd"]);
	const passes=[r.routes,r.routes];assert.deepEqual(r.builds,passes.map(hash));managedOwnerRoots("dotnet",passes,r.captures);
	assert.equal(hash({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,group: r.group,builds: passes,captures: r.captures}),r.comparison);
	assert.deepEqual(r.routes,old.routes);assert.deepEqual(r.sites.rows,old.sites.rows);
	const positions=managedOwnedShapeKeys("dotnet",r,r.candidate);
	assert.deepEqual(positions,managedOwnedShapeKeys("dotnet",old,old.candidate));
	for(const [i,v] of actual.installs.entries())
	{
		// Compiling the C# application in a fresh project can change the debug paths; each deployment was
		// hashed before and after moving it. All package-supplied bytes and both public outputs must match.
		const {deployed: first,...a}=v.trace,{deployed: second,...b}=c.installs[i].trace;
		for(const d of [first,second])assert.match(d,/^[a-f0-9]{64}$/u);
		assert.deepEqual(a,b);assert.notEqual(v.upload,c.installs[i].upload);
	}
	assert.equal(new Set(positions).size,20);for(const k of positions)assert.ok(!existing.has(k),k);return positions;
}
