/** @file Authenticate an ecosystem's original uploads before starting independent package installations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fetchManagedOwnedOrigin,managedOwnedVerifier,repairedManagedOwnedVerifier,managedOwnedRoutes} from "./candidate-managed-owned-origin.mjs";
import {managedOwnerRoots} from "./repaired-managed-owner-builds.mjs";

const pins={
	dotnet: ["2c36a5d8b3663d0593bd8b08180c2cc19da10c5ac201f6243cbba174fb54a69a",48206874662,147972868342]
	, jvm: ["b4ebc5ab8c7086f1cebb96a5e74f0cfcd0c898055e18a97c43d108d777a9f8c9",48206874813,147972868632]
	, php: ["c1a8cc34bd9f6d763a34160af652ed4cc72d7b76e34c0bd72b52567815cd8293",48202729974,147958887095]};
/**
 * Require the correct pinned checkout, ordered build captures, job conclusion and all original upload events.
 *
 * @param group - Managed ecosystem.
 * @param cwd - Immutable candidate's clean source checkout.
 * @param raw - Completed, independently reconstructed hosted receipt.
 * @param repair - Distinguish the repaired and historical products.
 */
export function managedOwnedInstallParent(group,cwd,raw,repair)
{
	assert.ok(Object.hasOwn(pins,group));const [sha,oldRun,oldJob]=pins[group],r=JSON.parse(raw),hash=v=>sha256(canonicalJson(v));
	const candidate=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":"226b7fe8db2bfef130b0587bcfabd9b218e1f759";
	assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),candidate);
	assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd,encoding: "utf8"}),"");
	assert.equal(raw.toString(),canonicalJson(r));if(!repair)assert.equal(sha256(raw),sha);
	const ids={run: r.hosted.run,job: r.hosted.job};
	if(!repair)assert.deepEqual(ids,{run: oldRun,job: oldJob});
	else if(group==="dotnet")assert.deepEqual(ids,{run: 49016462448,job: 150767670913});
	else if(group==="jvm")assert.deepEqual(ids,{run: 49042264206,job: 150851243255});
	else if(group==="php")assert.deepEqual(ids,{run: 49019043863,job: 150775996978});
	assert.deepEqual([r.scope,r.group,r.candidate,r.verifier,r.hosted.attempt],
		[repair?"repaired-managed-owned-checked-records":"managed-owned-checked-records",group,candidate,repair?repairedManagedOwnedVerifier:managedOwnedVerifier,1]);
	const origin=fetchManagedOwnedOrigin(group,ids,repair);
	assert.deepEqual([r.log,r.comparison,r.builds],[origin.log,origin.comparison,origin.builds]);
	assert.deepEqual(r.builds,[hash(r.routes),hash(r.routes)]);
	if(repair)
	{assert.deepEqual(r.captures.map(hash),origin.captures);managedOwnerRoots(group,[r.routes,r.routes],r.captures);}
	assert.deepEqual(r.routes.map(v=>v.route),managedOwnedRoutes);assert.deepEqual(r.sites.rows.map(v=>v.route),managedOwnedRoutes);
	for(const [k,a] of Object.entries(origin.uploads))assert.deepEqual(r.hosted.uploads[k],{id: a.id,bytes: a.size_in_bytes,digest: a.digest});
	return {candidate,origin};
}
