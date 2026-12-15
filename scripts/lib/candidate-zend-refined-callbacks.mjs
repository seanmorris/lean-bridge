/** @file Map each PHP-Wasm callback claim to a public declaration, its copied ABI slot and its checked Nat refinement. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {independentSubtypeReview,reviewPath} from "./candidate-independent-subtype.mjs";
import {zendCallbackBoundary} from "./candidate-zend-callback-clients.mjs";

const nat={kind: "primitive",name: "nat"},fin=n=>({kind: "fin",bound: String(n)});
const sub=checked=>({kind: "subtype",constructor: checked?"CallbackSubtypes.checkedPositive":null});
const sites={
	fin: [
		["scaler","closure","parameter",fin(10)],["visit","host","parameter",fin(5)]
		, ["counter","closure","result",fin(10)],["three","host","result",fin(3)]]
	, subtype: [
		["makeClosure","closure","parameter",sub(true)]
		, ["callHost","host","parameter",sub(false)]
		, ["makeClosure","closure","result",sub(false)]
		, ["callHost","host","result",sub(true)]]
};
const suites={
	fin: {module: "ReviewedCallbacks",fixture: "reviewed-callback-fin",app: "reviewed-callback-fin-consumers",helper: "callback-fin-php-wasm-fixture",common: "reviewed-callback-fin-fixture",prefix: "callbackFin"}
	, subtype: {module: "CallbackSubtypes",fixture: "callback-subtypes",app: "callback-subtype-consumers",helper: "callback-subtype-php-wasm-fixture",common: "callback-subtype-fixture",prefix: "callbackSubtype"}
};
const routes={"ordinary-source": "ordinary","reviewed-ir": "reviewed"};
const hash=v=>sha256(canonicalJson(v));
export const zendCallbackInstallSources={
	fin: "f7f3e52b3e236351a343514962dd82d7259bba8c0a6d74f32208f6996c36389e"
	, subtype: "9d3371e3ff6c101775e82eb4d94ac48300951699af4034218a6527c8d5a22440"
};
export const zendCallbackPins={
	fin: {
		sources: "2bb8c9a4be48727b171076a7bc1539d6a0d27b980bc3fe41cf4b1afe3ce93895"
		, review: "e918ead3c6867341d18f0face2392cda39b8bfa5da2b9d3ea830d197e061bf07"
		, sites: "7140e8671a8cfe777ce5a1acf777fee0a60abf7878bdad65fdba7f78d9e86c68"
		, trees: {"ordinary-source": "f2f6dc2b46ad85e19367b2c8c29c9277393ee9349ba0e0a37a8796530981b933","reviewed-ir": "c549e9a94c9da3ba7bddad736ab43060d2b82168a3772f46ca597a5bbe861788"}}
	, subtype: {
		sources: "c40a8c98f1f89e043bbb8f6a26daa7ff4d1b455cc6486dd708485ae8adde5412"
		, review: "f668e33a5f9b1ad8ba9033b207701849c013b121626804e92ab78ea8efeb76f2"
		, sites: "dcb6f11234acd872a518a242d4b1ea0cc24d3af6c99e260f0ffd90f0c993e20a"
		, trees: {"ordinary-source": "80ed24e93e5004b7ed9f7e0032177fc5b6c2f99dfad9a4df855ef4feef96a507","reviewed-ir": "8a66cb529a73f71d56b08a69e2bb4a5e1b07ee0f82ae95507939a8ffd263c106"}}
};
const one=(xs,id)=>{assert.equal(xs.length,1,id);return xs[0];};
/**
 * Check the public declarations for refined PHP-Wasm callbacks.
 *
 * @param suite - Selected application or signature suite.
 * @param ir - Public binding IR for this author route.
 */
export function checkZendCallbackDeclarations(suite,ir)
{
	for(const [name,direction,slot,refinement] of sites[suite])
	{
		const id="lean:"+suites[suite].module+"."+name;
		const d=one(ir.declarations.filter(d=>d.id===id),id);
		const ref=direction==="host"?d.parameters[0].type:d.result.type;assert.equal(ref.kind,"named");
		const t=one(ir.types.filter(t=>t.id===ref.id),ref.id);assert.equal(t.kind,"callback");
		const specs=t.source.extensions["lean-lang.org/refinements"];
		assert.deepEqual(slot==="parameter"?specs.parameters[0]:specs.result,refinement);
		assert.deepEqual(slot==="parameter"?t.callable.parameters[0].type:t.callable.result.type,nat);
	}
}
/**
 * Identify the verified callback positions in the generated model.
 *
 * @param suite - Selected application or signature suite.
 * @param model - Binding model emitted for this route.
 */
export function zendRefinedCallbackSites(suite,model)
{
	assert.ok(Object.hasOwn(suites,suite));assert.equal(model.profile,"php-wasm-copied-v1");assert.equal(model.pointerBits,32);
	const graph=model.copiedGraph,ir=model.bindingIr;
	return sites[suite].map(([name,direction,slot,refinement])=>{
		const label=suites[suite].module+"."+name,id="lean:"+label;
		const decl=one(ir.declarations.filter(d=>d.id===id),id),exp=one(model.exports.filter(e=>e.bindingId===id),id);
		const lowered=one(graph.exports.filter(e=>e.bindingId===id),id);
		assert.deepEqual([decl.source.declaration,exp.name,exp.symbol],[label,label,lowered.symbol+"_lean"]);
		const ref=direction==="host"?decl.parameters[0].type:decl.result.type;
		assert.equal(ref.kind,"named");assert.deepEqual(direction==="host"?lowered.parameters[0]:lowered.result,ref);
		const type=one(ir.types.filter(t=>t.id===ref.id),ref.id),abi=one(graph.callbacks.filter(t=>t.id===ref.id),ref.id);
		assert.equal(type.kind,"callback");assert.deepEqual(type.source.extensions["lean-lang.org/refinements"],abi.refinements);
		const parameter=slot==="parameter",spec=parameter?abi.refinements.parameters[0]:abi.refinements.result;
		assert.deepEqual(spec,refinement);
		assert.deepEqual(parameter?type.callable.parameters[0].type:type.callable.result.type,nat);
		assert.deepEqual(parameter?abi.parameters[0]:abi.result,nat);
		return {shape: suite,position: "callback-"+slot,direction,declaration: id,callback: ref.id,symbol: exp.symbol,refinement: spec};
	});
}

/**
 * Both author routes start from frozen source, never from a model inferred from this run's ordinary build.
 *
 * @param cwd - Clean immutable compiler checkout.
 * @param suite - Fin or Subtype callback workload.
 * @param product - Explicit original or repaired compiler revision.
 */
export async function zendCallbackInputs(cwd,suite,product=corpusCandidate)
{
	assert.ok(Object.hasOwn(suites,suite));const s=suites[suite],load=p=>import(pathToFileURL(join(cwd,p)));
	const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 16*2**20});
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},frozen=async p=>{const b=git("show","HEAD:"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	const dir="tests/fixtures/onboarding/"+s.fixture;
	const files=git("ls-tree","-r","--name-only","HEAD","--",dir).toString().trim().split("\n");
	assert.deepEqual(files.map(f=>f.slice(dir.length+1)).sort(),[s.module+".lean","LICENSE","lakefile.toml","lean-toolchain","package.json"].sort());
	for(const p of files)await frozen(p);
	const source=await frozen("tests/fixtures/"+s.app+"/php-wasm.php");
	for(const h of [s.helper,s.common,"php-wasm-fin-fixtures","type-corpus-php-wasm-install","type-corpus-php-wasm-browser","type-corpus-php-wasm-evidence"])
		await frozen("tests/helpers/"+h+".mjs");
	await frozen("tests/fixtures/type-corpus/consumers/php-wasm.mjs");
	const helper=await load("tests/helpers/"+s.helper+".mjs");
	const raw=suite==="subtype"?git("show","HEAD:"+reviewPath):null;
	const review=raw?independentSubtypeReview(raw):helper.callbackFinPhpWasmReview();if(raw)sources[reviewPath]=sha256(raw);
	assert.equal(hash(sources),zendCallbackPins[suite].sources);assert.equal(hash(review),zendCallbackPins[suite].review);
	const checkModel=(model,route)=>{
		assert.ok(Object.hasOwn(routes,route));
		const check=suite==="fin"?helper.checkCallbackFinPhpWasmModel:helper.checkCallbackSubtypePhpWasmModel;
		check(model,review,routes[route]);
		const found=zendRefinedCallbackSites(suite,model);assert.equal(hash(found),zendCallbackPins[suite].sites);return found;
	};
	const configFor=route=>{assert.ok(Object.hasOwn(routes,route));return helper[s.prefix+"PhpWasmConfiguration"](routes[route]);};
	const configure=async(root,route)=>{
		const config=configFor(route);
		await cp(join(cwd,dir),root,{recursive: true,errorOnExist: true,force: false});
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		if(route==="reviewed-ir")await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		return config;
	};
	const boundary=zendCallbackBoundary(suite,await frozen("tests/fixtures/php-wasm-callback-entry/callback-"+suite+".php"));
	sources["verifier:installed-boundary.php"]=sha256(boundary);
	assert.equal(hash(sources),zendCallbackInstallSources[suite]);
	const symbol=s.prefix==="callbackFin"?"CallbackFin":"CallbackSubtype";
	return {
		sources
		, review
		, source
		, helper
		, load
		, configure
		, config: configFor
		, checkModel
		, client: {"php-wasm": source}
		, bounds: {"php-wasm": boundary}
		, request: helper[s.prefix+"PhpWasmRequest"]
		, settings: {"php-wasm": helper[s.prefix+"PhpWasmSettings"]}
		, adapt: (b,mode)=>helper["adapt"+symbol+"PhpWasm"](b.toString(),mode)
		, checkOriginal: helper["check"+symbol+"PhpWasmExecutions"]};
}
