/** @file Require complete original/repaired recursive compilers and four independent stock installs before admitting two field positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveReviewedIr} from "../../tests/helpers/native-recursive-reviewed.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {zendEnvelopeHistory,zendEnvelopeSettings} from "./candidate-zend-envelope-inputs.mjs";
import {zendEnvelopeInputPins,zendEnvelopeInputHash,zendEnvelopeCodeTree,checkZendEnvelopeModel,checkZendEnvelopeBuild} from "./repaired-zend-envelope-build.mjs";
import {stockEnvelopeRoutes,stockEnvelopeReference,repairedEnvelopeProducer} from "./stock-zend-envelope-origin.mjs";
import {checkStockEnvelopeInstallation} from "./stock-zend-envelope-results.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Join each complete compiler document to its actual closed archive member.
 *
 * @param compiled - Complete actual compiler documents.
 * @param files - Independently reopened archive inventory.
 */
function checkCompiledMembers(compiled,files)
{
	for(const [key,path]of Object.entries({model: "model.json",component: "php-wasm-component.json",runtime: "runtime.json",inventory: "artifacts.json",metadata: "metadata.json"}))
	{
		const raw=Buffer.from(canonicalJson(compiled[key]));assert.deepEqual(files[(key==="runtime"?"runtime":"component")+"/package/compiled/"+path],{bytes: raw.length,sha256: sha256(raw)});
	}
}
export const stockEnvelopeStagePins={control: "4490e18b17e4948afed823789bfcd3b7bc1d74d579939448292a9c0a753e1c7b",repair: "9c828e20628810ad2aa6c817de256eb59fdb616ad8741d32aaa4bf92b8ccdfee"};
export const stockEnvelopeScope="independent-original-and-repaired-full-php-wasm-envelope-installations";

/** Read complete actual compiler captures, not invented historical cache, snapshot or return fields. */
export function stockEnvelopeCompilerPacket()
{
	const packet={};for(const mode of ["control","repair"])
	{
		const raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/zend-envelope-compilers-"+mode+".json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),stockEnvelopeStagePins[mode]);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.scope,"authenticated-complete-envelope-compiler-handoffs");assert.equal(v.reference,stockEnvelopeReference);assert.equal(v.product,mode==="control"?corpusCandidate:workshopPackageProduct);assert.deepEqual(Object.keys(v.records).sort(),stockEnvelopeRoutes);packet[mode]=v;
	}return packet;
}
/** Independently reconstruct the complete eighteen-export review and both configurations without invoking Lean. */
export function stockEnvelopeEvidenceInputs()
{
	const review=nativeRecursiveReviewedIr(),pin=zendEnvelopeInputPins();assert.equal(hash(review),pin.review);const config=route=>({schemaVersion: 1,modules: ["Recursive"],...route==="reviewed-ir"?{}:{exports: review.declarations.map(d=>d.source.declaration)},targets: {"php-wasm": zendEnvelopeSettings}}),inputs={review,config};for(const route of stockEnvelopeRoutes)assert.equal(hash(config(route)),pin.authors[route].configuration);return {...inputs,checkModel: (model,route)=>checkZendEnvelopeModel(model,route,inputs)};
}

/**
 * Require full compiler models and exact source/native/archive joins across both cold passes.
 *
 * @param row - Complete authenticated original or repaired author record.
 * @param mode - Original control or repaired SDK.
 * @param route - Ordinary or independently reviewed author.
 * @param inputs - Independent complete model/source contract.
 * @param roots - Global actual repaired author/output identities.
 */
export function checkStockEnvelopeCompiler(row,mode,route,inputs,roots)
{
	const history=zendEnvelopeHistory(),pin=zendEnvelopeInputPins(),p=row.packages,release=row.release;assert.ok(stockEnvelopeRoutes.includes(route));assert.ok(["control","repair"].includes(mode));assert.equal(hash(row.inspection.files),p.fileSet);assert.equal(row.inspection.scope,"independent-closed-envelope-archive-inspection");assert.deepEqual([release.sourceTree,release.contract.sites],[pin.authors[route].tree,history.routes[route].sites]);assert.deepEqual(p.archives,Object.fromEntries(Object.entries(release.archives).map(([r,a])=>[r,a.sha256])));if(mode==="control")
	{
		assert.deepEqual(Object.keys(row).sort(),["inspection","original","packages","release"]);const old=history.routes[route];assert.equal(row.original.compiled.length,2);assert.deepEqual(row.original.compiled[0],row.original.compiled[1]);assert.deepEqual(row.original.inspections,[row.inspection,row.inspection]);assert.deepEqual(row.original.observations.map(o=>o.pass),["first","second"]);for(const [i,actual]of row.original.compiled.entries())
		{
			const {model,component,runtime,inventory,metadata}=actual;checkCompiledMembers(actual,row.inspection.files);assert.deepEqual([hash(model),model.bindingIrSha256,hash(component),hash(runtime),hash(metadata)],[old.model,old.binding,p.component,old.runtime,component.metadataSha256]);assert.deepEqual(inputs.checkModel(model,route),release.contract);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual(inventory.files[component.library],component.wasmLibrary);const observed=row.original.observations[i];assert.equal(hash(observed.installed),old.installed);assert.deepEqual(observed.build,{candidate: corpusCandidate,route,sites: old.sites,source: old.source,review: old.review,tree: old.tree,receipt: old.receipt,archives: old.archives});assert.deepEqual([observed.project["Recursive.lean"],observed.project["lean-bridge.exports.json"]],[old.source,pin.authors[route].configuration]);assert.equal(observed.project["reviewed.binding-ir.json"]??null,old.review);
		}for(const [k,v]of Object.entries({runtime: p.runtime,loader: p.loader,archives: p.archives}))assert.deepEqual(v,old[k]);assert.deepEqual([release.model,release.binding,release.receipt],[old.model,old.binding,old.receipt]);return;
	}const builds=row.builds;assert.equal(builds.length,2);assert.deepEqual(builds[0].data,builds[1].data);for(const [i,pass]of ["first","second"].entries())
	{
		const {data: d,capture: c,returned}=builds[i];assert.deepEqual([c.route,c.pass],[route,pass]);checkZendEnvelopeBuild(c,d,inputs,roots);checkCompiledMembers({model: d.model,component: d.component,runtime: d.runtime,inventory: d.inventory,metadata: d.metadata},row.inspection.files);assert.deepEqual(returned,{...d.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),c.output);assert.deepEqual(release,{sourceTree: c.tree,binding: d.model.bindingIrSha256,model: c.model,receipt: c.receipt,archives: c.archives,contract: inputs.checkModel(d.model,route)});assert.deepEqual(row.inspection.files,d.packageSet.files);assert.deepEqual([p.component,p.runtime,p.loader],[hash(d.component),hash(d.runtime),d.packageSet.loaderIdentity]);
	}assert.deepEqual(row.group,{product: workshopPackageProduct,verifier: repairedEnvelopeProducer.verifier,suite: "envelope",route,sources: {product: workshopPackageProduct,codeTree: zendEnvelopeCodeTree,inputs: zendEnvelopeInputHash,files: pin.sources,review: pin.review},trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});
}

/**
 * Accept both products and authors before counting precisely the two recursive field sites.
 *
 * @param r - Collected complete installed Envelope receipt.
 * @param occupied - Already admitted matrix positions.
 */
export function checkStockEnvelope(r,occupied=new Set())
{
	const packet=stockEnvelopeCompilerPacket(),inputs=stockEnvelopeEvidenceInputs(),roots=new Set();assert.deepEqual([r.schemaVersion,r.scope,r.reference],[1,stockEnvelopeScope,stockEnvelopeReference]);for(const mode of ["control","repair"])
	{
		const {records,...authority}=packet[mode],{routes,...actual}=r[mode];assert.deepEqual(actual,{...authority,stage: stockEnvelopeStagePins[mode]});assert.deepEqual(Object.keys(routes).sort(),stockEnvelopeRoutes);const groups={};for(const route of stockEnvelopeRoutes)
		{
			const row=records[route],{compiler,execution}=routes[route];assert.equal(compiler,hash(row));checkStockEnvelopeCompiler(row,mode,route,inputs,roots);assert.deepEqual([execution.schemaVersion,execution.scope,execution.route,execution.product,execution.reference,execution.stage,execution.compiler],[1,"stock-php-wasm-complete-envelope-author",route,authority.product,stockEnvelopeReference,stockEnvelopeStagePins[mode],compiler]);checkStockEnvelopeInstallation(execution.stock,row);if(mode==="repair")groups[route]=hash(row.group);
		}if(mode==="repair")assert.equal(hash(groups),authority.provenance.comparison.envelope);
	}assert.equal(roots.size,8);return stockEnvelopeRoutes.map(route=>{const key=["php-wasm","recursive",route,"field"].join("/");assert.ok(!occupied.has(key),"already counted: "+key);return key;});
}
