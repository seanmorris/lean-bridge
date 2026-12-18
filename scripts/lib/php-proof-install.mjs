/** @file Public-name installs of authenticated proof packages. Expected rows are contracts, not producer observations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {inspectFinContainerEdgePhpArchive} from "../../tests/helpers/fin-container-edge-php-closure.mjs";
import {readOwnedPerlCallbackVariantTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {checkPhpProofModel,phpProofBoundaryOutput,phpProofZendSettings,phpProofRequest} from "./repaired-php-proof-inputs.mjs";
import {directProofErasurePhpReturnType} from "../../tests/helpers/direct-proof-erasure-php-report.mjs";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {wrapSignaturePhp} from "./candidate-zend-signatures.mjs";
import {reinstallComposer} from "./repaired-composer-install.mjs";
import {composerSignatureImage} from "./stock-composer-signature-callers.mjs";
import {openZendPackages} from "./candidate-zend-direct-fin-replay.mjs";
import {installStockZendSignatures} from "./stock-zend-signature-clients.mjs";
const hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: b.length,sha256: sha256(b)});
/**
 * Check the one-argument public declaration and the compiler's erased-proof metadata.
 *
 * @param api - Read hosted metadata for the selected revision.
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param profile - Selected host and toolchain profile.
 */
export function phpProofDeclarations(api,model,route,profile)
{
	checkPhpProofModel(model,route);const signature="function keep(mixed $"+(route==="ordinary-source"?"arg0":"value")+"): "+directProofErasurePhpReturnType(profile);
	assert.equal(api.split(signature).length,2);assert.doesNotMatch(api,/(?:\bTrue\b|\bproof\b|_before|_after)/iu);
	return {signature,runtimeParameters: 1,proofSlots: 0,erasedProofs: 2};
}
/**
 * Historical uploads lack the packager's original file inventory. Derive an explicitly labeled inventory from authenticated bytes, never an execution record.
 *
 * @param handoff - Verified package-set directory.
 * @param receipt - Original byte-authenticated package receipt.
 * @param model - Retained compiler model for this same archive.
 */
export async function derivePhpProofZendInventory(handoff,receipt,model)
{
	const files={},archives=[],metadata={};
	for(const p of receipt.packages)
	{
		const [a]=p.artifacts;assert.equal(p.artifacts.length,1);const bytes=await readFile(join(handoff,a.path));assert.deepEqual(identity(bytes),{bytes: a.bytes,sha256: a.sha256});
		const members=p.role==="api"?readClosedPackageZip(bytes):readOwnedPerlCallbackVariantTar(bytes,"package"),directory=p.role==="api"?"composer":p.role+"/package";
		for(const [path,b] of members)files[directory+"/"+path]=identity(b);
		metadata[p.role]=JSON.parse(members.get(p.role==="api"?"composer.json":"package.json"));
		archives.push({role: p.role,ecosystem: p.ecosystem,name: p.name,version: p.version,directory,archive: basename(a.path),bytes: a.bytes,sha256: a.sha256});
	}
	const extra=metadata.runtime.leanBridge;
	return {schemaVersion: 1
		, kind: "lean-bridge-php-wasm-copied-package-set"
		, profile: "php-wasm-copied-loading-v1"
		, component: model.component
		, componentIdentity: metadata.component.leanBridge.componentIdentity
		, runtimeIdentity: extra.runtimeIdentity
		, loaderIdentity: extra.loaderIdentity
		, npmSettings: phpProofZendSettings["php-wasm"].npm
		, composerSettings: phpProofZendSettings["php-wasm"].composer
		, archives
		, files};
}
/**
 * Independently install each public PHP package and execute both callers before and after relocation.
 *
 * @param options - PHP proof packages, interpreter settings and application inputs.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.handoffs - Release handoffs to stage for the client.
 * @param options.models - Binding models for the selected targets.
 * @param options.components - Published component packages by profile.
 * @param options.packageSet - Package set for this route.
 * @param options.phpVersion - PHP interpreter version for this trial.
 * @param options.engine - PHP-Wasm interpreter package used by the application.
 * @param options.blob - Read a pinned file from the producer revision.
 * @param options.environment - Environment for the isolated process.
 */
export async function installPhpProofRoute({route,inputs,handoffs,models,components,packageSet,phpVersion,engine,blob,environment})
{
	assert.equal(process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerSignatureImage);
	const native=await readVerifiedPackageSetReceipt({receiptPath: join(handoffs.native,"package-set-receipt.json")}),zend=await readVerifiedPackageSetReceipt({receiptPath: join(handoffs.zend,"package-set-receipt.json")});
	const [p]=native.receipt.packages;assert.equal(native.receipt.packages.length,1);const [a]=p.artifacts,archive=join(handoffs.native,a.path),b=await readFile(archive);
	const {members,receipt: inner,receiptBytes}=inspectFinContainerEdgePhpArchive(b,a.sha256);
	assert.deepEqual(JSON.parse(members.get("lean-bridge/component/model.json")),models.native);
	assert.equal(sha256(members.get("lean-bridge/component/native-component.json")),components.native.nativeComponentReceiptSha256);
	assert.deepEqual([inner.sourceIdentity,inner.bindingIrSha256,inner.runtimeIdentity],[models.native.sourceIdentity,models.native.bindingIrSha256,p.runtimeIdentity]);
	const declarations=phpProofDeclarations(members.get("src/Api.php").toString(),models.native,route,"php-native"),nativeReceipt=JSON.parse(members.get("lean-bridge/component/native-component.json"));
	const lib="native/linux-x64/"+basename(nativeReceipt.library);assert.ok(members.has(lib));
	const applications={};
	for(const which of ["original","boundary"])
	{
		const weak=(which==="original"?inputs.client:inputs.bounds)[route]["php-native"],strict=strictFinPhp(weak),sources={weak: sha256(weak),strict: sha256(strict)};
		const facts={inner: sha256(receiptBytes),api: sha256(members.get("src/Api.php")),component: sha256(members.get(lib)),sources};
		applications[which]={sources,call: await reinstallComposer({archive: a,facts},archive,{callers: {weak,strict}},{version: phpVersion,packageReceipt: p},"proof-"+which)};
		console.log(route+" native PHP "+which+": weak/strict before and after relocation passed");
	}
	const set=packageSet??await derivePhpProofZendInventory(handoffs.zend,zend.receipt,models.zend),modelBytes=Buffer.from(canonicalJson(models.zend)),release={receipt: zend.result.receiptSha256
		, sourceTree: zend.receipt.source.treeSha256
		, model: sha256(modelBytes)
		, binding: models.zend.bindingIrSha256
		, archives: Object.fromEntries(zend.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};
	const sources=Object.fromEntries(["original","boundary"].map(which=>[which,Object.fromEntries(["weak","strict"].map(mode=>[mode,wrapSignaturePhp((which==="original"?inputs.client:inputs.bounds)[route]["php-wasm"],mode)]))]));
	const {packages}=await openZendPackages({handoff: handoffs.zend,receipt: zend.receipt,modelBytes,release,group: {tools: {runtime: set.runtimeIdentity}},packageSet: set},
		{settings: phpProofZendSettings["php-wasm"],declarations: (api,m)=>phpProofDeclarations(api,m,route,"php-wasm"),sources,request: phpProofRequest});
	assert.equal(set.componentIdentity,components.phpWasm.componentReceiptSha256);
	const trial={route
		, release
		, clients: {"php-wasm": {rows: ["original","boundary"].map(id=>({
			id
			, source: sha256((id==="original"?inputs.client:inputs.bounds)[route]["php-wasm"])
			, executions: zendFinTuples.map(at=>({at,observation: {output: id==="original"?"direct-proof-php:1005\n":phpProofBoundaryOutput,word_bits: 32,php: "8.4.1"}}))}))}}};
	const stock=await installStockZendSignatures({id: "proof",handoff: handoffs.zend,inputs: {...inputs,client: inputs.client[route],bounds: inputs.bounds[route]},records: {first: {trial,packages}},engine,blob,environment});
	return {native: {receipt: native.result.receiptSha256,archive: a,inner: sha256(receiptBytes),declarations,applications},zend: {receipt: zend.result.receiptSha256,packages: packages.zend,inventory: {origin: packageSet?"retained-producer-inventory":"derived-from-authenticated-archives",sha256: hash(set)},expected: trial,stock}};
}
