/** @file Prepare stock Composer callers for the selected signature release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {composerSignatures} from "./candidate-composer-signatures.mjs";
import {reinstallComposer} from "./repaired-composer-install.mjs";
export const composerSignatureImage="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
/**
 * Prepare the Composer signature consumer for the selected author route.
 *
 * @param product - Immutable product revision under test.
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param old - Original package record for the same author routes.
 */
export async function stockComposerSignatureRoute(product,suite,route,root,old)
{
	const s=composerSignatures[suite],{pkg,group}=old,host="php-native",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerSignatureImage);
	assert.equal(receipt.packages.length,1);const [p]=receipt.packages;
	assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,p.target,p.role,p.name,p.version,p.artifacts],[pkg.receipt,pkg.tree,host,"component","example/"+s.package,"1.0.0",[pkg.artifact]]);
	const picked=Object.entries(pkg.libs).filter(([n])=>/^native\/linux-x64\/libcomponent_[a-f0-9]{20}\.so$/u.test(n));
	assert.equal(picked.length,1);const component=picked[0][1].sha256,observations=[];
	for(const [i,caller] of ["original","boundary"].entries())
	{
		const weak=i?await readFile(new URL("../../tests/fixtures/candidate-php-signatures/"+suite+".php",import.meta.url)):execFileSync("git",["show",product+":tests/fixtures/"+s.client]);
		const strict=strictFinPhp(weak),sources={weak: sha256(weak),strict: sha256(strict)},previous=old.trials.first.clients[host].observations[i];
		assert.deepEqual([caller,sources.weak,sources.strict],[previous.id,previous.source,previous.strict]);
		const facts={inner: pkg.manifest,api: pkg.api,component,sources},calls=await reinstallComposer({archive: pkg.artifact,facts},join(root,pkg.artifact.path),
			{callers: {weak,strict}},{version: group.tools.version,packageReceipt: p},"signature-"+suite+"-"+caller);
		assert.deepEqual([calls.phpSha256,calls.composerSha256],[group.tools.php,group.tools.composer]);observations.push({caller,sources,calls});
	}
	return {route,receipt: result.receiptSha256,archive: pkg.artifact,image: composerSignatureImage,observations};
}
