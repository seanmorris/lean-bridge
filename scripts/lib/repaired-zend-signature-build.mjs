/** @file Bind PHP-Wasm signature observations to the actual cold compiler return and all three package roles. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readExportConfiguration} from "../../src/analyze/export-configuration.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const signatureSourceChange=["tests/helpers/copied-fixture-install.mjs","d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5","d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"];
// Captured independently from the six configured author trees, before running the compiler.
export const signatureSnapshots={
	"direct-fin": {"ordinary-source": "c0799858100445359de1e91b0c370f27ed7caefaa1982a8ef286fd6021b61aa6","reviewed-ir": "02841907780c8d7b18faf3f9cb62d8daf7b0dc88a7b04cf269081a0dd8c78110"}
	, defaults: {"ordinary-source": "177c37c8d4c74678f356147a6ea2bc2417bd3c4c14924a32ef3a3a1412e88fd9","reviewed-ir": "cddcb39a8481c4d9a91d1672e7054b5f79ab8d8e59419f3d38bd06450472a41f"}
	, dependent: {"ordinary-source": "afbb43c99fee4e9e3a15bf00495718936948a115879920db6798275d9889ace4","reviewed-ir": "604b444a686bffbf9435367dcf5a0f05d3d401647c4f7d3ae36bd1726b6812e7"}
	, specializations: {"ordinary-source": "9b31045789db558d72bceb0e3daa660e499ca17d56a08f472f3aaa30e8a5ed03","reviewed-ir": "41c4d1725ffe46c290dd540881c6997627adf901a0707a1aa110c033d976b705"}
};
/**
 * Compare the Zend signature source inputs across releases.
 *
 * @param sources - Pinned source identities.
 * @param earlier - Source identities from the preceding release.
 */
export function repairedZendSignatureSources(sources,earlier)
{
	const [helper,old,current]=signatureSourceChange;assert.equal(sources[helper],current);
	assert.equal(sha256(canonicalJson({...sources,[helper]: old})),earlier);return sha256(canonicalJson(sources));
}
/**
 * Check the Zend signature build and its isolated roots.
 *
 * @param c - Recorded application or producer evidence.
 * @param options - Expected signature inputs and compiler outputs.
 * @param options.suite - Selected application or signature suite.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.pass - First or second isolated build.
 * @param options.tree - Expected source tree digest.
 * @param options.config - Original author and consumer configuration.
 * @param options.review - Reviewed binding input.
 * @param options.model - Binding model emitted for this route.
 * @param options.receipt - Authenticated package receipt.
 * @param options.roots - Previously seen build roots used to check isolation.
 */
export function checkZendSignatureCapture(c,{suite,route,pass,tree,config,review,model,receipt,roots})
{
	const {manifest: m}=c;
	assert.deepEqual([c.product,c.route,c.pass,c.targets,c.cache,c.config,c.review,c.model,c.receipt],[workshopPackageProduct,route,pass,["php-wasm"],{policy: "off",directory: null},config,review,sha256(canonicalJson(model)),sha256(canonicalJson(receipt))]);
	assert.deepEqual([m.schemaVersion,m.profile,m.packageSet,m.component,m.bindingIrSha256,m.source.treeSha256],[1,"php-wasm-copied-v1","packages/php-wasm/php-wasm-package-set.json",model.component,model.bindingIrSha256,tree]);
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder,model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[m.profile,32,"little",tree,review]);
	assert.deepEqual([m.reviewedBindingIrSha256??null,m.source.lakeSnapshotSha256,m.source.toolchain],[model.sourceIdentity.reviewedBindingIr?.semanticSha256??null,signatureSnapshots[suite][route],"leanprover/lean4:v4.32.2"]);
	assert.deepEqual([sha256(model.sourceIdentity.exportConfigurationSource),model.sourceIdentity.exportConfigurationSha256],[config,m.configurationSha256]);
	assert.deepEqual(receipt.profiles,[{id: m.profile,bindingIrSha256: m.bindingIrSha256,runtimeIdentity: m.runtimeIdentity}]);assert.equal(receipt.source.treeSha256,tree);
	assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["api","component","runtime"]);assert.equal(m.packages.length,3);
	for(const p of receipt.packages)
	{
		const [a]=p.artifacts;assert.equal(p.artifacts.length,1);
		assert.deepEqual(m.packages.filter(v=>v.role===p.role),[{role: p.role,name: p.name,version: p.version,ecosystem: p.ecosystem,path: a.path,bytes: a.bytes,sha256: a.sha256,archive: a.path.split("/").at(-1)}]);
	}
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused PHP-Wasm compiler directory");roots.add(id);}
}
/**
 * Observe the Zend signature compiler invocations.
 *
 * @param suite - Selected application or signature suite.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function observeZendSignatureBuild(suite,roots)
{
	return async(options,built,product,route,pass,bytes,tree)=>{
		const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),model=JSON.parse(bytes);
		const raw=await readFile(join(output,"php-wasm-release.json")),manifest=JSON.parse(raw);
		assert.deepEqual(built,{...manifest,output,targets: ["php-wasm"]});assert.equal(canonicalJson(manifest),raw.toString());
		const config=await readExportConfiguration(author),review=route==="reviewed-ir"?sha256(await readFile(join(author,"api.binding-ir.json"))):null;
		assert.equal(config.sha256,manifest.configurationSha256);assert.equal(config.sourceSha256,sha256(await readFile(join(author,"lean-bridge.exports.json"))));
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
		const c={product,route,pass,targets: options.targets,cache: options.cache,author: sha256(author),output: sha256(output),config: config.sourceSha256,review,model: sha256(bytes),receipt: result.receiptSha256,manifest};
		checkZendSignatureCapture(c,{suite,route,pass,tree,config: c.config,review,model,receipt,roots});return c;
	};
}
