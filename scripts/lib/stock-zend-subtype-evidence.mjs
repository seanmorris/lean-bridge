/** @file Require complete scalar Subtype compiler captures and four genuine fresh stock installs before admitting four direct sites. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {basename} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {phpWasmSubtypeReview,phpWasmSubtypeRefinements} from "../../tests/helpers/php-wasm-subtype-fixture.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {zendSubtypeDeclarations,checkShippedZendSubtypeModel,checkZendSubtypeExecutions} from "./candidate-zend-subtype.mjs";
import {checkZendSubtypeBuild,zendSubtypeInputPins,zendSubtypeInputHash,zendSubtypeCodeTree,zendSubtypeRuntime} from "./repaired-zend-subtype-build.mjs";
import {checkStockZendInstallationResult} from "./stock-zend-signature-results.mjs";
import {scalarSubtypeRoutes,scalarSubtypeHistory,scalarSubtypeControl,scalarSubtypeRepaired} from "./stock-zend-subtype-origin.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
export const scalarSubtypeScope="independent-original-and-repaired-php-wasm-direct-subtype-installations";
/** Read only the actual authenticated provenance and compiler-row identities captured before stock execution. */
export function scalarSubtypeEvidencePins()
{
	const raw=readFileSync(new URL("../../tests/fixtures/repaired-zend-subtype/provenance.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),"05a23a90bc7cd6e64f932bd50be7eaf2feea1e3cbcf27b2b7eed2fab2db3e6a5");assert.equal(raw.toString(),canonicalJson(v));return v;
}
/** Complete actual compiler documents are retained once, independently of all future application execution evidence. */
export function scalarSubtypeCompilerPacket()
{
	const pins=scalarSubtypeEvidencePins(),packet={};for(const mode of ["control","repair"])
	{
		const raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/zend-subtype-compilers-"+mode+".json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),pins[mode].stage);assert.equal(raw.toString(),canonicalJson(v));packet[mode]=v;
	}return packet;
}
/**
 * Join the independently authored twelve-export review to original compiler configurations and generated sources.
 *
 * @param packet - Complete reauthenticated original compiler packet.
 */
export function scalarSubtypeEvidenceInputs(packet)
{
	const pin=zendSubtypeInputPins(),review=phpWasmSubtypeReview(),config=route=>JSON.parse(packet.records[route].models.first.sourceIdentity.exportConfigurationSource),sources=pin.sources,inputs={review,config,sources};assert.equal(hash(review),pin.review);for(const route of scalarSubtypeRoutes)assert.equal(hash(config(route)),pin.authors[route].configuration);
	/**
	 * Check all constructors, projections, original generated Lean source and both full compiler models.
	 *
	 * @param model - Full actual scalar wasm32 model.
	 * @param route - Ordinary or independently reviewed author.
	 */
	function checkModel(model,route)
	{
		assert.ok(scalarSubtypeRoutes.includes(route));assert.equal(model.schemaVersion,route==="reviewed-ir"?3:2);assert.equal(reviewedContractDifference(review,model.bindingIr),null);const sites=zendSubtypeDeclarations(model.bindingIr,phpWasmSubtypeRefinements);checkShippedZendSubtypeModel(model,sites,inputs,route);return sites;
	}return {...inputs,checkModel};
}
/**
 * Require a complete independently pinned compiler record, never merely selected hand-written scalar signatures.
 *
 * @param row - Actual retained original or repaired full compiler author.
 * @param mode - Original control or repaired compiler.
 * @param route - Ordinary source or independent review.
 * @param inputs - Independent source, configuration and full model checker.
 * @param history - Accepted original author record.
 * @param roots - Global actual repaired source/output identities.
 */
export function checkScalarSubtypeCompiler(row,mode,route,inputs,history,roots)
{
	const pins=scalarSubtypeEvidencePins();assert.equal(hash(row),pins[mode].records[route]);const expected=history.trials.first.clients["php-wasm"].rows.map(({id,source,executions})=>({id,source,executions}));assert.deepEqual(row.expectations,expected);for(const r of expected)checkZendSubtypeExecutions(r.id,r.executions);if(mode==="control")
	{
		const {models,expectations,...rest}=row;assert.ok(expectations);assert.deepEqual(rest,history);assert.deepEqual(models.first,models.second);for(const pass of ["first","second"])
		{assert.equal(hash(models[pass]),row.trials[pass].release.model);assert.deepEqual(inputs.checkModel(models[pass],route),row.trials[pass].release.contract);}return;
	}assert.equal(mode,"repair");const {builds,group: g,release,packages: {zend: p}}=row,sources={product,codeTree: zendSubtypeCodeTree,inputs: zendSubtypeInputHash,files: inputs.sources,review: hash(inputs.review)};assert.equal(builds.length,2);assert.deepEqual(builds[0].data,builds[1].data);assert.deepEqual(g,{product,verifier: scalarSubtypeRepaired.verifier,suite: "direct-subtype",route,sources,trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});for(const [i,pass]of ["first","second"].entries())
	{
		const {data: d,capture: c,returned}=builds[i];assert.deepEqual([c.route,c.pass],[route,pass]);checkZendSubtypeBuild(c,d,inputs,roots);assert.deepEqual(returned,{...d.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),c.output);assert.deepEqual(release,{sourceTree: c.tree,binding: d.model.bindingIrSha256,model: c.model,receipt: c.receipt,archives: c.archives,contract: inputs.checkModel(d.model,route)});assert.deepEqual(release.contract,history.trials[pass].release.contract);assert.deepEqual(p.archives,Object.fromEntries(d.receipt.packages.map(p=>[p.role,p.artifacts[0].sha256])));assert.deepEqual(p.coordinates,Object.fromEntries(d.receipt.packages.map(p=>[p.role,{name: p.name,version: p.version}])));assert.deepEqual([p.declarations,p.api,p.component,p.loader,p.runtime,p.fileSet,p.drivers,p.tools],[d.model.bindingIr.declarations.map(d=>d.id),d.packageSet.files["composer/src/Api.php"].sha256,hash(d.component),d.packageSet.loaderIdentity,hash(d.runtime),hash(d.packageSet.files),phpWasmDriverHashes,{runtime: zendSubtypeRuntime}]);assert.deepEqual(p.libs,{[basename(d.component.library)]: d.component.wasmLibrary,[basename(d.runtime.library)]: d.runtime.files[d.runtime.library]});
	}assert.deepEqual([p.declarations,p.coordinates,p.drivers],[history.packages.zend.declarations,history.packages.zend.coordinates,history.packages.zend.drivers]);
}
/**
 * Qualify both products and both complete authors before counting only direct parameter/result sites.
 *
 * @param r - Collected original/repaired stock scalar Subtype receipt.
 * @param occupied - Already admitted installed matrix positions.
 */
export function checkStockScalarSubtype(r,occupied=new Set())
{
	const pins=scalarSubtypeEvidencePins(),packet=scalarSubtypeCompilerPacket(),inputs=scalarSubtypeEvidenceInputs(packet.control),history=scalarSubtypeHistory(),roots=new Set(),keys=[];assert.deepEqual([r.schemaVersion,r.scope,r.reference],[1,scalarSubtypeScope,scalarSubtypeControl]);for(const mode of ["control","repair"])
	{
		const {routes,...actual}=r[mode],{records,...authority}=pins[mode];assert.ok(records);assert.deepEqual(actual,authority);assert.deepEqual(Object.keys(routes).sort(),scalarSubtypeRoutes);const groups={};for(const route of scalarSubtypeRoutes)
		{
			const row=packet[mode].records[route],{compiler,execution}=routes[route];assert.equal(compiler,hash(row));checkScalarSubtypeCompiler(row,mode,route,inputs,history.routes[route],roots);groups[route]=hash(row.group);assert.deepEqual([execution.schemaVersion,execution.scope,execution.route,execution.product,execution.stage,execution.reference,execution.compiler],[1,"stock-php-wasm-direct-subtype-author",route,r[mode].product,r[mode].stage,scalarSubtypeControl,compiler]);const release=mode==="repair"?row.release:row.trials.first.release;checkStockZendInstallationResult("direct-subtype",execution.stock,row.packages.zend,{release,expectations: row.expectations});
		}assert.equal(hash(groups),authority.provenance.comparison[mode==="repair"?"direct-subtype":"subtype"]);
	}assert.equal(roots.size,8);for(const route of scalarSubtypeRoutes)for(const position of ["parameter","result"])
	{const key=["php-wasm","subtype",route,position].join("/");assert.ok(!occupied.has(key),"already counted: "+key);keys.push(key);}assert.equal(new Set(keys).size,4);return keys;
}
