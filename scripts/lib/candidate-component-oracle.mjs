/** @file Compare PHP and WIT's actual installed observations with the already accepted four-host Lean oracle. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { componentOracleTargets,oracleRoutes } from "./candidate-oracle-handoff.mjs";

// Result hashes in the authenticated original native-oracle-corpus.json. A new
// target combination can change the package graph, but not the Lean answers.
export const nativeOracleAnswers={
	shop: "33312a158f315152c2d11b10d114224f79ead443b83830b9e22c630d56d7e38e"
	, telemetry: "57d693058655afd6a8f11f0b29e444fefd567ea7904a138caa05e7a7c3cf4d9f"
};

/**
 * Check the graph and the observed results; the candidate's own host-specific
 * validators additionally check offline Composer and Wasmtime execution.
 *
 * @param id - One of the two independent Lean source libraries.
 * @param route - Authoring path.
 * @param copies - The two independently verified original build summaries.
 * @param runs - Emitted installed observations from the unchanged candidate.
 */
export function componentOracleAgreement(id,route,copies,runs)
{
	assert.ok(Object.hasOwn(nativeOracleAnswers,id) && oracleRoutes.includes(route));
	assert.equal(copies.length,2); assert.deepEqual(copies[0],copies[1]);
	const base=copies[0],answers=nativeOracleAnswers[id];
	assert.deepEqual(base.archives.map(a=>a.target),componentOracleTargets);
	assert.equal(new Set(base.archives.map(a=>a.runtime)).size,1);
	assert.deepEqual(runs.map(r=>r.profile),componentOracleTargets);
	for(const [i,r] of runs.entries())
	{
		const a=base.archives[i];
		assert.deepEqual([r.library,r.path,r.independentBuilds],[id,route,2]); assert.equal(Boolean(r.reviewed),route==="reviewed-ir");
		assert.deepEqual([r.bindingIrSha256,r.sourceTreeSha256,r.declarationEvidence.modelSha256,r.receiptSha256,r.runtimeIdentity],[base.bindingIr,base.source,base.model,base.receipt,a.runtime]);
		assert.deepEqual([r.archive.target,r.archive.path,r.archive.sha256,r.archiveSha256],[a.target,a.archive.path,a.archive.sha256,a.archive.sha256]);
		assert.ok(r.isolation.sourcesRemovedBeforeInstall && r.isolation.compilerPathDisabled && r.isolation.offlineInstall);
		assert.equal(r.observation.profile,r.profile); assert.equal(r.oracleEvidence.resultSha256,answers);
		assert.equal(sha256(canonicalJson(r.oracle)),answers);
	}
	assert.deepEqual(runs[0].oracle,runs[1].oracle);
}
