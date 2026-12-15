/** @file Observe the original Zend price fixture's two author routes without replacing its compiler or installed callers. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readExportConfiguration} from "../../src/analyze/export-configuration.mjs";
export const zendPriceRoutes=["ordinary","reviewed"];
/**
 * Authenticate the original PHP-Wasm price producer and its recorded inputs.
 */
export async function zendPriceControl()
{
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/zend-prices.json",import.meta.url));assert.equal(sha256(b),"2f789da96ce9499cb8ebe9a9fc83ccd088d2d39824b7706a60836ffb04eb8c11");return JSON.parse(b);
}
/**
 * Check the uncached price build against its requested paths and retain the package identities.
 *
 * @param b - Completed compiler result with project and output paths.
 * @param options - Build or replay settings for the selected host.
 * @param actual - Options actually passed to the compiler.
 */
export async function collectZendPriceBuild(b,options,actual)
{
	const cache={policy: "off",directory: null};assert.deepEqual(actual,{...options,cache});const author=await realpath(options.projectRoot),out=await realpath(options.outputRoot);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(out,"package-set-receipt.json")});
	assert.deepEqual([b.targets,b.output,b.profile,b.source.treeSha256],[["php-wasm"],out,"php-wasm-copied-v1",receipt.source.treeSha256]);
	const old=(await zendPriceControl()).groups.original.records.first.rows;
	const keys=zendPriceRoutes.filter(k=>old[k].tree===b.source.treeSha256);assert.equal(keys.length,1);const [route]=keys,row=old[route],reviewed=route==="reviewed";
	const cfg=await readFile(join(author,"lean-bridge.exports.json")),review=reviewed?sha256(await readFile(join(author,"api.binding-ir.json"))):null;
	const config=await readExportConfiguration(author);assert.deepEqual([config.sourceSha256,config.sha256],[sha256(cfg),b.configurationSha256]);
	assert.deepEqual([b.bindingIrSha256,review],[row.identity.bindingIrSha256,row.identity.reviewedSourceSha256]);
	assert.deepEqual(receipt.profiles,[{id: b.profile,bindingIrSha256: b.bindingIrSha256,runtimeIdentity: b.runtimeIdentity}]);
	const packs=Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.role,{name: p.name,version: p.version,archive: p.artifacts[0]}];}));
	assert.deepEqual(Object.keys(packs).sort(),["api","component","runtime"]);assert.equal(b.packages.length,3);
	for(const p of b.packages)assert.deepEqual(packs[p.role],{name: p.name,version: p.version,archive: {path: p.path,bytes: p.bytes,sha256: p.sha256}});
	return {route,author: sha256(author),output: sha256(out),cache,config: sha256(cfg),review,tree: row.tree,binding: b.bindingIrSha256,runtime: b.runtimeIdentity,receipt: result.receiptSha256,packs};
}
/**
 * Compare both price builds with their released archives and original public records.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param records - Retained downstream records indexed by build pass.
 * @param reference - Original producer evidence for the same projects.
 */
export function checkZendPriceBuilds(captures,records,reference)
{
	const roots=new Set();
	assert.deepEqual(captures.map(c=>c.pass),["first","second"]);
	for(const [i,c] of captures.entries())
	{
		assert.deepEqual(c.builds.map(v=>v.route),zendPriceRoutes);
		for(const [j,b] of c.builds.entries())
		{
			const row=records[c.pass].rows[b.route],old=reference.groups.original.records.first.rows[b.route];
			assert.deepEqual([b.tree,b.review,b.binding,row.contract],[old.tree,old.identity.reviewedSourceSha256,old.identity.bindingIrSha256,old.contract]);
			assert.deepEqual([b.tree,b.binding,b.review,b.runtime,b.receipt,b.cache],[row.tree,row.identity.bindingIrSha256,row.identity.reviewedSourceSha256,row.runtime,row.receipt,{policy: "off",directory: null}]);
			assert.deepEqual(Object.keys(b.packs).sort(),["api","component","runtime"]);
			for(const a of row.archives)
			{const p=b.packs[a.role];assert.deepEqual([p.name,p.version,p.archive.bytes,p.archive.sha256],[a.name,a.version,a.bytes,a.sha256]);assert.ok(p.archive.path.endsWith("/"+a.archive));}
			assert.equal(row.archives.length,3);for(const k of [b.config,b.output,b.author])assert.match(k,/^[a-f0-9]{64}$/u);
			for(const k of [b.output,b.author])
			{assert.ok(!roots.has(k));roots.add(k);}
			if(i)assert.deepEqual(relocatedBuildFacts(b),relocatedBuildFacts(captures[0].builds[j]));
		}
	}
	assert.equal(roots.size,8);assert.notEqual(captures[0].builds[0].config,captures[0].builds[1].config);
	return sha256(canonicalJson(captures));
}
