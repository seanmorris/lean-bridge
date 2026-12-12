/** @file Join an original installed-consumer replay and its build record to the four retained handoffs. */
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {ownedCheckedRecordManagedSelection} from "../../tests/helpers/owned-checked-record-managed-fixture.mjs";
import {managedOwnedCounts,managedOwnedRoutes as routes} from "./candidate-managed-owned-origin.mjs";

/**
 * Reconstruct the expected author identities without opening any producer report or running Lean.
 *
 * @param group - Target used to generate each author configuration.
 * @param read - Read exact bytes from the pinned product.
 */
export async function managedOwnedSelections(group,read)
{
	assert.ok(group==="wit" || Object.hasOwn(managedOwnedCounts,group));
	const result={};
	for(const route of routes)
	{
		const dir=await mkdtemp(join(tmpdir(),"managed-checked-author-"));
		try
		{
			const base="tests/fixtures/onboarding/owned-checked-records/",lean=read(base+"OwnedCheckedRecords.lean");
			const data={"OwnedCheckedRecords.lean": lean,"lakefile.toml": read(base+"lakefile.toml"),"lean-toolchain": read(base+"lean-toolchain")};
			const sel=ownedCheckedRecordManagedSelection(route,group), config=canonicalJson(sel.configuration), ir=canonicalJson(sel.reviewedIr);
			data["lean-bridge.exports.json"]=config;
			if(sel.authorRoute==="reviewed") data["api.binding-ir.json"]=ir;
			for(const [f,b] of Object.entries(data)) await writeFile(join(dir,f),b,{flag: "wx"});
			result[route]={src: sha256(lean),tree: (await inspectLeanProject(dir)).sourceTreeSha256,config: sha256(config),ir: sha256(ir)};
		} finally
		{await rm(dir,{recursive: true});}
	}
	return result;
}

/**
 * Join the installed tests to their author selections and their original published handoffs.
 *
 * @param group - Selected managed target.
 * @param rows - Installed results in route order.
 * @param build - Build receipts for those routes.
 * @param actual - Package-set receipts opened during this pass.
 * @param saved - Independently retained package-set receipts.
 * @param selections - Expected per-route author inputs.
 */
export function checkManagedOwnedPass(group,rows,build,actual,saved,selections)
{
	assert.ok(Object.hasOwn(managedOwnedCounts,group));
	for(const xs of [rows,build]) assert.deepEqual(xs.map(v=>v.route),routes);
	for(const xs of [actual,saved]) assert.equal(xs.length,routes.length);
	for(const [n,row] of rows.entries())
	{
		const a=actual[n], b=build[n], receipt=sha256(canonicalJson(a));
		assert.deepEqual(b.selection,selections[row.route]);
		assert.deepEqual(saved[n],a,"Retained archive differs from this pass's receipt");
		const cs=Object.fromEntries(Object.entries(managedOwnedCounts[group]).map(([host,count])=>[host,row.route.endsWith("-full")?count:4]));
		assert.deepEqual([row.receiptSha256,b.receipt,b.packages,b.tree,b.selection.tree,row.checks,b.checks],
			[receipt,receipt,a.packages,a.source.treeSha256,a.source.treeSha256,cs,cs]);
		assert.equal(b.selection.src,"65226b9f8cafb1ff9e5c54dd680efc2939158fd9c4be1da2aaf8c069c1e1eb89");
		for(const val of [b.tree,b.selection.config,b.selection.ir]) assert.match(val,/^[a-f0-9]{64}$/u);
	}
	assert.equal(new Set(build.map(v=>v.tree)).size,4);
	assert.equal(new Set(build.map(v=>v.receipt)).size,4);
}
