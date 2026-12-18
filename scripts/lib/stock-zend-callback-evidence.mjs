/** @file Require complete compiler provenance and real original/repaired stock executions before admitting exactly ten callback/field sites. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {basename} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackFinPhpWasmReview,checkCallbackFinPhpWasmModel} from "../../tests/helpers/callback-fin-php-wasm-fixture.mjs";
import {checkCallbackSubtypePhpWasmModel} from "../../tests/helpers/callback-subtype-php-wasm-fixture.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {zendCallbackPins,zendRefinedCallbackSites} from "./candidate-zend-refined-callbacks.mjs";
import {zendCallbackBoundary} from "./candidate-zend-callback-clients.mjs";
import {checkZendTileFieldModel,checkZendTileExecutions} from "./candidate-zend-tile-field.mjs";
import {checkZendCallbackBuild,zendCallbackInputPins,zendCallbackCodeTree,zendCallbackInputsHash,zendCallbackSourceRecipes,zendCallbackRuntime} from "./repaired-zend-callback-build.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {callbackRoutes,callbackSuites,originalCallbackReferences,repairedCallbackProducer} from "./stock-zend-callback-origin.mjs";
import {callbackExpectations} from "./stock-zend-callback-packages.mjs";
import {checkStockZendInstallationResult} from "./stock-zend-signature-results.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const stockCallbackScope="independent-original-and-repaired-php-wasm-callback-installations";
/**
 * Read only the actual authenticated compiler/Actions pins captured before stock execution.
 *
 * @param file - Fixed fixture basename, never a caller-supplied path.
 * @param digest - Independent canonical raw-byte identity.
 */
function pinned(file,digest)
{
	const raw=readFileSync(new URL("../../tests/fixtures/repaired-zend-callbacks/"+file+".json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),digest);assert.equal(raw.toString(),canonicalJson(v));return v;
}
/** Actual first-attempt provenance and eight complete compiler record identities, not synthetic execution trials. */
export const callbackCompilerPins=()=>({provenance: pinned("provenance","9830e336d5774762e000e21850730367865ba9af99bd409ed86aa8e04387f83c"),records: pinned("compiler-records","5b4ec5e0a4f01e5172563f23b804b3eab241a21caa0cdca9c54e47059f474b8f")});
/** Full authenticated compiler files are retained once, separately from all new application observations. */
export function callbackCompilerPacket()
{
	const pins=callbackCompilerPins(),packet={};for(const mode of ["control","repair"])
	{
		const raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/zend-callback-compilers-"+mode+".json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),pins.provenance[mode].stage);assert.equal(raw.toString(),canonicalJson(v));packet[mode]=v;
	}return packet;
}
/**
 * Recover the independently pinned review and original programs, never a review inferred from an ordinary model.
 *
 * @param suite - Fin or Subtype callback corpus.
 * @param control - Complete reauthenticated original compiler rows for both authors.
 */
export function callbackEvidenceInputs(suite,control)
{
	assert.ok(callbackSuites.includes(suite));const source=control["reviewed-ir"].models.first.sourceIdentity.reviewedBindingIr.source,review=JSON.parse(source);assert.equal(sha256(source),zendCallbackPins[suite].review);assert.equal(source,canonicalJson(review));if(suite==="fin")assert.deepEqual(review,callbackFinPhpWasmReview());const folder=suite==="fin"?"reviewed-callback-fin-consumers":"callback-subtype-consumers",client=readFileSync(new URL("../../tests/fixtures/"+folder+"/php-wasm.php",import.meta.url)),bounds=zendCallbackBoundary(suite,readFileSync(new URL("../../tests/fixtures/php-wasm-callback-entry/callback-"+suite+".php",import.meta.url)));
	/**
	 * Check the entire exported API, independent review, both callback directions and exact refinement slots.
	 *
	 * @param model - Full actual compiled wasm32 model.
	 * @param route - Explicit ordinary or reviewed author.
	 */
	function checkModel(model,route)
	{
		assert.ok(callbackRoutes.includes(route));(suite==="fin"?checkCallbackFinPhpWasmModel:checkCallbackSubtypePhpWasmModel)(model,review,route==="reviewed-ir"?"reviewed":"ordinary");const sites=zendRefinedCallbackSites(suite,model);assert.equal(hash(sites),zendCallbackPins[suite].sites);if(suite==="fin")checkZendTileFieldModel(model);return sites;
	}return {sources: zendCallbackInputPins()[suite].sources,review,client: {"php-wasm": client},bounds: {"php-wasm": bounds},checkModel};
}
/**
 * Check complete cold-pair data, manifests, archives and private roots against the independently pinned original contract.
 *
 * @param suite - Fin or Subtype callbacks.
 * @param route - Actual author route.
 * @param row - Retained complete original or repaired compiler row.
 * @param mode - Original control or repaired compiler.
 * @param inputs - Independently pinned original sources and review.
 * @param history - Independently accepted original author.
 * @param roots - Cross-suite global set of actual repaired private source/output roots.
 */
export function checkCallbackCompilerRow(suite,route,row,mode,inputs,history,roots)
{
	assert.ok(["control","repair"].includes(mode));assert.equal(hash(row),callbackCompilerPins().records[mode][suite][route]);assert.deepEqual(row.expectations,callbackExpectations(suite,history,inputs));if(mode==="control")
	{
		const {models,expectations,...actual}=row;assert.ok(expectations);assert.deepEqual(actual,history);assert.deepEqual(Object.keys(models).sort(),["first","second"]);assert.deepEqual(models.first,models.second);for(const pass of ["first","second"])
		{assert.equal(hash(models[pass]),row.trials[pass].release.model);assert.deepEqual(inputs.checkModel(models[pass],route),row.trials[pass].release.contract);}return;
	}const {group: g,builds,release,packages: {zend: p}}=row,pin=zendCallbackInputPins()[suite],recipe={product,codeTree: zendCallbackCodeTree,inputs: zendCallbackInputsHash,suite,files: inputs.sources,review: pin.review};assert.equal(hash(recipe),zendCallbackSourceRecipes[suite]);assert.equal(builds.length,2);assert.deepEqual(builds[0].data,builds[1].data);assert.deepEqual(g,{product,verifier: repairedCallbackProducer.verifier,suite,route,sources: recipe,trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});assert.deepEqual(Object.keys(row.packages),["zend"]);for(const [i,pass]of ["first","second"].entries())
	{
		const {data: d,capture: c,returned}=builds[i];assert.deepEqual([c.suite,c.route,c.pass],[suite,route,pass]);checkZendCallbackBuild(c,d,inputs,roots);assert.deepEqual(returned,{...d.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),c.output);assert.deepEqual(release,{sourceTree: c.tree,binding: d.model.bindingIrSha256,model: c.model,receipt: c.receipt,archives: c.archives,contract: inputs.checkModel(d.model,route)});assert.deepEqual(release.contract,history.trials[pass].release.contract);assert.deepEqual(p.archives,Object.fromEntries(d.receipt.packages.map(p=>[p.role,p.artifacts[0].sha256])));assert.deepEqual(p.coordinates,Object.fromEntries(d.receipt.packages.map(p=>[p.role,{name: p.name,version: p.version}])));assert.deepEqual([p.declarations,p.api,p.component,p.loader,p.runtime,p.fileSet,p.drivers,p.tools],[release.contract,d.packageSet.files["composer/src/Api.php"].sha256,hash(d.component),d.packageSet.loaderIdentity,hash(d.runtime),hash(d.packageSet.files),phpWasmDriverHashes,{runtime: zendCallbackRuntime}]);assert.deepEqual(p.libs,{[basename(d.component.library)]: d.component.wasmLibrary,[basename(d.runtime.library)]: d.runtime.files[d.runtime.library]});
	}assert.deepEqual([p.declarations,p.coordinates,p.drivers],[history.packages.zend.declarations,history.packages.zend.coordinates,history.packages.zend.drivers]);
}
/**
 * Qualify both independently installed generations, without conflating compiler captures with execution evidence.
 *
 * @param r - Complete collected original/repaired receipt for this suite.
 * @param suite - Explicit expected callback suite.
 * @param occupied - Already admitted matrix positions.
 * @param roots - Global repaired compiler source/output identities across both suites.
 */
export function checkStockCallbackSuite(r,suite,occupied=new Set(),roots=new Set())
{
	const references=originalCallbackReferences(),history=references.suites[suite],pins=callbackCompilerPins(),packet=callbackCompilerPacket(),inputs=callbackEvidenceInputs(suite,packet.control.records[suite]);assert.deepEqual([r.schemaVersion,r.scope,r.suite,r.reference],[1,stockCallbackScope,suite,references.verification.receipts[suite]]);const keys=[];for(const mode of ["control","repair"])
	{
		const part=r[mode],expected=pins.provenance[mode],{routes,...authority}=part;assert.deepEqual(authority,expected);assert.deepEqual(Object.keys(routes).sort(),callbackRoutes);const groups={};for(const route of callbackRoutes)
		{
			const {execution}=routes[route],compiler=packet[mode].records[suite][route],old=history.routes[route];assert.equal(routes[route].compiler,hash(compiler));checkCallbackCompilerRow(suite,route,compiler,mode,inputs,old,roots);groups[route]=hash(compiler.group);assert.deepEqual([execution.schemaVersion,execution.scope,execution.suite,execution.route,execution.product,execution.stage,execution.reference,execution.compiler],[1,"stock-php-wasm-callback-author",suite,route,part.product,part.stage,r.reference,hash(compiler)]);const release=mode==="repair"?compiler.release:compiler.trials.first.release;checkStockZendInstallationResult("callback-"+suite,execution.stock,compiler.packages.zend,{release,expectations: compiler.expectations});if(suite==="fin")checkZendTileExecutions(execution.stock.installed.boundary.executions);hex(hash(execution));
		}assert.equal(hash(groups),part.provenance.comparison[suite]);
	}for(const route of callbackRoutes)for(const position of ["callback-parameter","callback-result",...suite==="fin"?["field"]:[]])keys.push(["php-wasm",suite,route,position].join("/"));assert.equal(keys.length,suite==="fin"?6:4);assert.equal(new Set(keys).size,keys.length);for(const key of keys)assert.ok(!occupied.has(key),"already counted: "+key);return keys;
}
