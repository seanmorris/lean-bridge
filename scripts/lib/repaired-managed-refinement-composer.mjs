/** @file Restore the callback component by Composer name and exercise the original PHP client's strict and weak forms. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {managedRefinements} from "./candidate-managed-callback-fin.mjs";
import {reinstallComposer} from "./repaired-composer-install.mjs";

/**
 * Run the original application and the original strict-mode derivation with Composer only.
 *
 * @param options - Verified handoff, fixture checkout, caller digest and selected callback suite.
 */
export async function reinstallManagedRefinementComposer(options)
{
	const {cwd,root,kind,record,program}=options;assert.ok(Object.hasOwn(managedRefinements,kind));
	const spec=managedRefinements[kind],weak=await readFile(join(cwd,"tests/fixtures/callback-"+kind+"-consumers/php-native.php"),"utf8");
	assert.equal(sha256(weak),program);assert.equal(weak.split("declare(strict_types=0);").length,2);
	const strict=weak.replace("declare(strict_types=0);","declare(strict_types=1);"),sources={weak: program,strict: sha256(strict)};
	const {readVerifiedPackageSetReceipt}=await import(pathToFileURL(join(cwd,"src/release/package-set-receipt.mjs")));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});assert.equal(result.receiptSha256,record.receipt);
	const pkg=receipt.packages.find(p=>p.target==="php-native"),facts=record.packs["php-native"],[archive]=facts.artifacts;
	assert.deepEqual([pkg.name,pkg.version,pkg.runtimeIdentity,pkg.artifacts],["lean-bridge/"+spec.artifact,"1.0.0",record.runtime,[archive]]);
	const trace=await reinstallComposer({archive,facts: {inner: facts.manifest,api: facts.api,component: facts.component,sources}},join(root,archive.path),{callers: {weak,strict}},{version: "8.3.6",packageReceipt: pkg},kind);
	return {archive: archive.sha256,sources,...trace};
}
