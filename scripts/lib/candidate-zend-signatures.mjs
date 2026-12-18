/** @file Exact wasm32 public calls for defaults, live Fin bounds, and finite specializations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {composerInputs,composerSignatures,configureComposer} from "./candidate-composer-signatures.mjs";
import {checkDefaultSites} from "./candidate-managed-defaults.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {specializedApplications} from "./candidate-specialization.mjs";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";
export const zendSignatureHost="php-wasm";
export const zendSignaturePins={
	defaults: {sources: "9ac73f6b7c7ad7b37c29dac9c7acf0722ec7e12fb39f3b728057e3fdcf6b2306",reviewSha: "354a10f1a218add83d620d1e747c79c9ddaa580d6ff988f58f87c1716d3bce48",trees: {"ordinary-source": "c57acc17c5e4e6291ad9d179a8b042047d6071171c809c0c73d36dc25b2755c2","reviewed-ir": "bfbb3bad8282ea8d5d52527a918023599b227edbb61a420c4dc719c61dc37838"}}
	, dependent: {sources: "1356879c9ebcb70431ca5324a1379f0ff318d292c6e7c7c64604ce1ac19e02a1",reviewSha: "f10fde74fd67949f090d6d05b4fd0d0e649d8f49912668f07cf76c0cdb7efba4",trees: {"ordinary-source": "b1a9e9031fbe70f3ca384b82385b1979a1de98f1b7ef206d0291b739fe8cf26e","reviewed-ir": "d9f36e7f4d310b562d7a5faad6838e729f78eeea35fe1cbc9e7c45d018f0e06d"}}
	, specializations: {sources: "aca232f444a396382f5eabe6566356689a2e526952ef68d965b58263fb0bad36",reviewSha: "9eeaf66d36179833abfec6748f5bf666760af36d29a7fcbe3577e99ab956d97e",trees: {"ordinary-source": "962aaa59dd0a113b343df9775ed57e4e87071fa3c01d8bd37cb4e8a066852ba2","reviewed-ir": "a14ba628c2bf56c56fc53b220876d0a0ff1600b23157ccba36700249ff0f3267"}}
};
export const zendSignatureProjection={
	defaults: {namespace: "LeanDefaults",probe: "word",npm: "@example/optionalparameters-php-wasm",composer: "example/optionalparameters-php-wasm"}
	, dependent: {namespace: "LeanDependentfin",probe: "mirror",npm: "dependentfin-wasm",composer: "example/dependentfin-wasm"}
	, specializations: {namespace: "LeanSpecialized",probe: "echo_word",npm: "lean-bridge-specialized-wasm",composer: "lean-bridge/specialized-wasm"}
};
/**
 * Load the release configuration for a PHP-Wasm signature.
 *
 * @param id - Identifier of the selected test suite.
 */
export const zendSignatureSettings=id=>{const s=zendSignatureProjection[id],coordinate=name=>({name,version: "1.0.0"});return {[zendSignatureHost]: {npm: coordinate(s.npm),composer: coordinate(s.composer)}};};
/**
 * Select the package request for the given installation arrangement.
 *
 * @param id - Identifier of the selected test suite.
 * @param arrangement - Selected package installation layout.
 */
export function zendSignatureRequest(id,arrangement)
{
	assert.ok(["embedded","composer"].includes(arrangement));const s=zendSignatureProjection[id];
	return JSON.stringify({module: s.namespace,operations: {probe: s.probe},autoload: arrangement==="composer"?"vendor/autoload.php":"vendor/"+s.composer+"/bootstrap.php"})+"\n";
}
// Keep the actual assertions and stdout. The host driver handles autoloading and reads one JSON object.
/**
 * Prepare a PHP caller for the selected lexical typing mode.
 *
 * @param bytes - Original archive or receipt bytes.
 * @param mode - Install or application mode under test.
 */
export function wrapSignaturePhp(bytes,mode)
{
	assert.ok(["weak","strict"].includes(mode));const src=bytes.toString(),head="<?php\ndeclare(strict_types=0);\nrequire 'vendor/autoload.php';\n";
	assert.ok(src.startsWith(head)&&!src.includes("?>")&&!src.includes("ob_start("));
	return "<?php\ndeclare(strict_types="+Number(mode==="strict")+");\nob_start();\n"+src.slice(head.length)
		+"\n$output = ob_get_clean();\necho json_encode(['output' => $output, 'word_bits' => PHP_INT_SIZE * 8, 'php' => PHP_VERSION], JSON_THROW_ON_ERROR), \"\\n\";\n";
}
/**
 * Collect signature sources from the immutable product.
 *
 * @param cwd - Working directory of the source checkout.
 * @param id - Identifier of the selected test suite.
 * @param product - Immutable product revision under test.
 */
export async function zendSignatureInputs(cwd,id,product=corpusCandidate)
{
	const h=zendSignatureHost,base=await composerInputs(cwd,id,product),{load,ordinary,review}=base,sources={...base.sources};
	const sig=composerSignatures[id],expected=zendSignatureSettings(id)[h];delete sources["verifier:"+id+".php"];
	const get=async p=>{const b=await readFile(join(cwd,p));assert.deepEqual(b,execFileSync("git",["show",product+":"+p],{cwd}));sources[p]=sha256(b);return b;};
	const suite=id==="specializations",clientPath="tests/fixtures/"+(suite?"specialization-consumers/php-wasm.php":sig.client);
	if(suite)
	{
		const helper=(await get("tests/helpers/signature-specialization-php-wasm.mjs")).toString();
		for(const coord of [expected.npm.name,expected.composer.name])assert.ok(helper.includes('name: "'+coord+'"'));
	}else
	{
		const f=await load("tests/helpers/"+sig.helpers[0]+".mjs");assert.deepEqual((f.optionalParameterTargets??f.dependentFinTargets)[h],[h,expected]);
	}
	for(const p of ["tests/helpers/type-corpus-php-wasm-install.mjs","tests/helpers/type-corpus-php-wasm-browser.mjs","tests/helpers/type-corpus-php-wasm-evidence.mjs","tests/fixtures/type-corpus/consumers/php-wasm.mjs"])await get(p);
	const original=await get(clientPath),file=(id==="dependent"?"candidate-php-signatures":"candidate-zend-signatures")+"/"+id+".php";
	const boundary=await readFile(new URL("../../tests/fixtures/"+file,import.meta.url));sources["verifier:"+file]=sha256(boundary);
	for(const b of [original,boundary])for(const m of ["weak","strict"])wrapSignaturePhp(b,m);
	return {load,review,sources,ordinary,client: {[h]: original},bounds: {[h]: boundary},configure: (root,route)=>configureComposer(cwd,root,id,route,review,ordinary,zendSignatureSettings(id))};
}
/**
 * Check installed signature calls for the selected deployment.
 *
 * @param id - Identifier of the selected test suite.
 * @param which - Deployment arrangement under review.
 * @param executions - Recorded downstream application runs.
 */
export function checkZendSignatureExecutions(id,which,executions)
{
	assert.ok(Object.hasOwn(composerSignatures,id)&&["original","boundary"].includes(which));
	assert.deepEqual(executions.map(e=>e.at).sort(),zendFinTuples);
	for(const e of executions)assert.deepEqual(e.observation,{output: composerSignatures[id][which],word_bits: 32,php: "8.4.1"});
}
/**
 * Verify the published model against the author project.
 *
 * @param id - Identifier of the selected test suite.
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param load - Load a helper from the immutable product checkout.
 * @param dir - Working directory for the selected host.
 */
export async function zendSignatureModel(id,model,route,root,load,dir)
{
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder],["php-wasm-copied-v1",32,"little"]);
	if(id==="dependent")
	{const r=Object.fromEntries(model.exports.map(e=>[e.name,e.refinements]));assert.equal(model.exports.length,2);assert.deepEqual(r,liveRefinements);return r;}
	if(id==="specializations")return specializedApplications(model.bindingIr);
	assert.equal(id,"defaults");const fields=checkDefaultSites(model.bindingIr,route==="ordinary-source"?"arg0":"value0");
	const {optionalParameterPhpWasmRecordNames: names}=await load("tests/helpers/optional-parameter-packages.mjs");
	const out=join(root,"php-wasm/component"),docs={};await mkdir(join(dir,"compiler"));for(const n of names)
	{
		docs[n]=await readFile(join(out,n));await copyFile(join(out,n),join(dir,"compiler",n));
	}
	const records=verifyZendDefaultDocuments(docs,model);return {fields,records};
}
/**
 * Check that the published default-argument examples match the generated API.
 *
 * @param docs - Generated declarations and documentation under review.
 * @param model - Binding model emitted for this route.
 */
export function verifyZendDefaultDocuments(docs,model)
{
	assert.deepEqual(Object.keys(docs).sort(),["artifacts.json","binding-ir.json","generated.lean","metadata.json","model.json","php-wasm-component.json"]);
	const parsed=k=>{const x=JSON.parse(docs[k]);assert.equal(docs[k].toString(),canonicalJson(x));return x;};
	const receipt=parsed("php-wasm-component.json"),art=parsed("artifacts.json");assert.deepEqual(parsed("model.json"),model);assert.deepEqual(parsed("binding-ir.json"),model.bindingIr);parsed("metadata.json");
	assert.deepEqual([art.profile,receipt.profile,receipt.bindingIrSha256,receipt.modelSha256,receipt.adaptersSha256,receipt.metadataSha256],
		["php-wasm-copied-v1","php-wasm-copied-v1",hashBindingIr(model.bindingIr),sha256(docs["model.json"]),sha256(docs["generated.lean"]),sha256(docs["metadata.json"])]);
	assert.doesNotMatch(docs["generated.lean"].toString(),/(?:sorry|unsafeCast|\baxiom\b)/u);
	assert.equal(receipt.exports.length,model.bindingIr.declarations.length);const records={};
	for(const [n,b] of Object.entries(docs))
	{records[n]=sha256(b);if(n!=="artifacts.json")assert.deepEqual(art.files[n],{bytes: b.length,sha256: records[n]});}
	return records;
}
