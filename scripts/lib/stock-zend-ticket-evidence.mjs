/** @file Require complete original/repaired owned compilers and four independent stock installs before admitting four callback positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {leasedClosureFieldReviewedIr} from "../../tests/helpers/owned-aggregate-fixture.mjs";
import {checkTicketExchangePositions} from "../../tests/helpers/staged-quote-project.mjs";
import {checkStockTicketTrace} from "./stock-zend-ticket-trace.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {zendTicketHistory} from "./candidate-zend-ticket-inputs.mjs";
import {zendTicketInputPins,zendTicketInputHash,zendTicketCodeTree,checkZendTicketModel,checkZendTicketBuild} from "./repaired-zend-ticket-build.mjs";
import {stockTicketRoutes,stockTicketReference,repairedTicketProducer} from "./stock-zend-ticket-origin.mjs";
import {checkStockTicketInstallation} from "./stock-zend-ticket-results.mjs";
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
export const stockTicketStagePins={control: "77106c6d306dc302b9f0ca0c44add1adddc517288f24f029b9ef9fce1a1fc546",repair: "4e4f4199dbe67d86f6213b19731d4692a37ed89d993b14588ebf19a7cc9e5646"};
export const stockTicketScope="independent-original-and-repaired-full-php-wasm-ticket-installations";

/** Read complete actual compiler captures, not invented historical cache, snapshot or return fields. */
export function stockTicketCompilerPacket()
{
	const packet={};for(const mode of ["control","repair"])
	{
		const raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/zend-ticket-compilers-"+mode+".json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),stockTicketStagePins[mode]);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.scope,"authenticated-complete-ticket-compiler-handoffs");assert.equal(v.reference,stockTicketReference);assert.equal(v.product,mode==="control"?corpusCandidate:workshopPackageProduct);assert.deepEqual(Object.keys(v.records).sort(),stockTicketRoutes);packet[mode]=v;
	}return packet;
}
/** Independently reconstruct the complete ten-export review and both configurations without invoking Lean. */
export function stockTicketEvidenceInputs()
{
	const review=leasedClosureFieldReviewedIr({staged: true,ticketExchange: true}),reviewRaw=canonicalJson(review),pin=zendTicketInputPins();assert.equal(sha256(reviewRaw),pin.review);const config=route=>pin.authors[route].config,inputs={review,reviewRaw,config,checkPositions: checkTicketExchangePositions};for(const route of stockTicketRoutes)assert.equal(hash(config(route)),pin.authors[route].configuration);return {...inputs,checkModel: (model,route)=>checkZendTicketModel(model,route,inputs)};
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
export function checkStockTicketCompiler(row,mode,route,inputs,roots)
{
	const history=zendTicketHistory(),pin=zendTicketInputPins(),p=row.packages,release=row.release;assert.ok(stockTicketRoutes.includes(route));assert.ok(["control","repair"].includes(mode));assert.equal(hash(row.inspection.files),p.fileSet);assert.equal(row.inspection.scope,"independent-closed-ticket-archive-inspection");assert.equal(release.sourceTree,pin.authors[route].tree);assert.equal(release.contract.resource,"lean:Owned.Ticket");assert.deepEqual(p.archives,Object.fromEntries(Object.entries(release.archives).map(([r,a])=>[r,a.sha256])));if(mode==="control")
	{
		assert.deepEqual(Object.keys(row).sort(),["inspection","original","packages","release"]);const old=history.routes[route];assert.equal(row.original.compiled.length,2);assert.deepEqual(row.original.compiled[0],row.original.compiled[1]);assert.deepEqual(row.original.inspections,[row.inspection,row.inspection]);assert.deepEqual(row.original.observations.map(o=>o.pass),["first","second"]);for(const [i,actual]of row.original.compiled.entries())
		{
			const {model,component,runtime,inventory,metadata}=actual;checkCompiledMembers(actual,row.inspection.files);assert.deepEqual([hash(model),model.bindingIrSha256,hash(component),hash(runtime),hash(metadata)],[old.model,old.binding,p.component,old.runtime,component.metadataSha256]);assert.deepEqual(inputs.checkModel(model,route),release.contract);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual(inventory.files[component.library],component.wasmLibrary);const observed=row.original.observations[i];assert.equal(hash(observed.installed),old.installed);assert.deepEqual(observed.build,{candidate: corpusCandidate,route,source: old.source,tree: old.tree,receipt: old.receipt,archives: old.archives});assert.deepEqual(observed.project,pin.authors[route].files);
		}for(const [k,v]of Object.entries({runtime: p.runtime,loader: p.loader,archives: p.archives}))assert.deepEqual(v,old[k]);assert.deepEqual([release.model,release.binding,release.receipt],[old.model,old.binding,old.receipt]);return;
	}const builds=row.builds;assert.equal(builds.length,2);assert.deepEqual(builds[0].data,builds[1].data);for(const [i,pass]of ["first","second"].entries())
	{
		const {data: d,capture: c,returned}=builds[i];assert.deepEqual([c.route,c.pass],[route,pass]);checkZendTicketBuild(c,d,inputs,roots);checkCompiledMembers({model: d.model,component: d.component,runtime: d.runtime,inventory: d.inventory,metadata: d.metadata},row.inspection.files);assert.deepEqual(returned,{...d.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),c.output);assert.deepEqual(release,{sourceTree: c.tree,binding: d.model.bindingIrSha256,model: c.model,receipt: c.receipt,archives: c.archives,contract: inputs.checkModel(d.model,route)});assert.deepEqual(row.inspection.files,d.packageSet.files);assert.deepEqual([p.component,p.runtime,p.loader],[hash(d.component),hash(d.runtime),d.packageSet.loaderIdentity]);
	}assert.deepEqual(row.group,{product: workshopPackageProduct,verifier: repairedTicketProducer.verifier,suite: "ticket",route,sources: {product: workshopPackageProduct,codeTree: zendTicketCodeTree,inputs: zendTicketInputHash,files: pin.sources,review: pin.review},trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});
}

/**
 * Accept both products and authors before counting precisely the four resource callback sites.
 *
 * @param r - Collected complete installed Ticket receipt.
 * @param occupied - Already admitted matrix positions.
 */
export function checkStockTicket(r,occupied=new Set())
{
	const packet=stockTicketCompilerPacket(),inputs=stockTicketEvidenceInputs(),roots=new Set();assert.deepEqual([r.schemaVersion,r.scope,r.reference],[1,stockTicketScope,stockTicketReference]);for(const mode of ["control","repair"])
	{
		const {records,...authority}=packet[mode],{routes,...actual}=r[mode];assert.deepEqual(actual,{...authority,stage: stockTicketStagePins[mode]});assert.deepEqual(Object.keys(routes).sort(),stockTicketRoutes);const groups={};for(const route of stockTicketRoutes)
		{
			const row=records[route],{compiler,execution}=routes[route];assert.equal(compiler,hash(row));checkStockTicketCompiler(row,mode,route,inputs,roots);assert.deepEqual([execution.schemaVersion,execution.scope,execution.route,execution.product,execution.reference,execution.stage,execution.compiler],[1,"stock-php-wasm-complete-ticket-author",route,authority.product,stockTicketReference,stockTicketStagePins[mode],compiler]);checkStockTicketInstallation(execution.stock,row);checkStockTicketTrace(execution.stock,execution.trace);if(mode==="repair")groups[route]=hash(row.group);
		}if(mode==="repair")assert.equal(hash(groups),authority.provenance.comparison.ticket);
	}assert.equal(roots.size,8);return stockTicketRoutes.flatMap(route=>["callback-parameter","callback-result"].map(position=>{const key=["php-wasm","resource",route==="ordinary"?"ordinary-source":"reviewed-ir",position].join("/");assert.ok(!occupied.has(key),"already counted: "+key);return key;}));
}
