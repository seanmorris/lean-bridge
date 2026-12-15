/** @file Checks shared by the original-upload replay and compact ledger reader. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedDiagnosticCount,managedDiagnosticPattern} from "../../tests/helpers/optional-parameter-installed-contract.mjs";
import {managedDefaultHosts,checkManagedDefaultOutputs,rejectedDefaultSites} from "./candidate-managed-defaults.mjs";
import {checkManagedPackageTrace} from "./candidate-managed-specialization-replay.mjs";

export const defaultsLane={
	run: 48275136953
	, job: 148202820480
	, verifier: "30755b39a50fedd7bd995b4d9cf4db5f5dc24d68"
	, tag: "managed-defaults"
	, workflow: "candidate-managed-defaults.yml"
	, title: "Installed optional parameters in Java, Kotlin and C#"
	, setup: ["Check out the verifier and boundary clients","Check out the immutable candidate","Install pinned Lean and downstream managed tools"]
	, execution: "Run both clean builds and all relocated default callers"};
export const defaultsJar="org/leanbridge/optionalparameters/1.0.0/optionalparameters-1.0.0.jar";
/**
 * Hash the canonical managed default-argument facts.
 *
 * @param v - Value to encode in canonical form.
 */
export const factsHash=v=>sha256(canonicalJson(v));
/**
 * Match public default operations and the negative client to the installed packages.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param sources - Source identities for the downstream application.
 * @param invalid - Caller source containing the expected invalid operations.
 * @param packages - Packages supplied to the installed application.
 */
export function defaultWitness(t,sources,invalid,packages)
{
	const witness={};assert.deepEqual(Object.keys(t.clients).sort(),Object.keys(managedDefaultHosts).sort());
	for(const [h,{target,ext}] of Object.entries(managedDefaultHosts))
	{
		const row=t.clients[h],src="tests/fixtures/optional-parameter-consumers/"+h,original=sources[src+"."+ext],boundary=sources["verifier:bounds."+ext],bad=sources[src+"-invalid."+ext];
		assert.equal(sha256(invalid[h]),bad);assert.equal(row.negative.source,bad);
		const {diagnostic,lines,count}=row.negative,pattern=managedDiagnosticPattern(h);
		assert.equal(count,managedDiagnosticCount(h,diagnostic));assert.ok(count>=2);
		// Reject diagnostics for a generated wrapper or an unrelated source at the same line number.
		const file=new RegExp("(?:^|[/\\\\\\s])consumer\\."+ext+"(?=[:(])","iu");
		const actual=diagnostic.split(/\r?\n/u).filter(l=>file.test(l)).join("\n");
		assert.deepEqual(lines,rejectedDefaultSites(h,invalid[h],actual,pattern));
		assert.deepEqual(row.observations.map(o=>[o.id,o.source]),[["original",original],["boundary",boundary]]);
		const outputs=row.observations.map(o=>[o.original,o.relocated]);assert.equal(row.checks,checkManagedDefaultOutputs(h,outputs));
		if(packages)checkManagedPackageTrace(h,row,packages[target],defaultsJar,[original,boundary]);
		witness[h]={archive: row.archive,original,boundary,checks: row.checks,invalid: bad,outputs};
	}
	return witness;
}
