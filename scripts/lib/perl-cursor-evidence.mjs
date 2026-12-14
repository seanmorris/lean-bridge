/** @file Full original/repaired compiler metadata and independent stock iterator executions qualify exactly two signature positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {dialsRoutes as routes} from "./candidate-dials.mjs";
import {originalPerlCursor,perlCursorAuthority,originalCursorProducer as oldProducer,originalCursorReplayPin} from "./perl-cursor-original.mjs";
import {perlCursorContracts,perlCursorContractsHash,checkStockPerlCursorData} from "./stock-perl-cursor.mjs";
import {checkPerlCursorCapture,perlCursorSourceRecipe} from "./repaired-perl-cursor.mjs";
import {repairedPerlCursorProducer as p} from "./repaired-perl-cursor-origin.mjs";
import {checkStockPerlCursorReceipt} from "./stock-perl-cursor-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,names)=>assert.deepEqual(Object.keys(v).sort(),[...names].sort());
export const perlCursorScope="independent-installed-perl-synchronous-iterators";
export const perlCursorHosted={
	hosted: {run: p.run,job: p.job,verifier: p.verifier,attempt: 1}
	, log: "d50c9f79377a6eca866a19e92b9a0fcf695594e4355b0e5815ee67861c9a75ea"
	, comparison: "67d9f6a52b8a540ce141edb05935d13f678a208ea5b238d6797bed23fd6add31"
	, uploads: {
		"ordinary-source": {id: 16815773702,bytes: 51852791,digest: "sha256:a3b8d97e80bd6b1641a9acb4dbed40e41a26c98921e890f9bcf6c73040aff7e8"}
		, "reviewed-ir": {id: 16815728795,bytes: 51868283,digest: "sha256:b19469930c8346d1b453784002f7ad93966ab2a8c942ed48405c5ee87e0bc41f"}
	}
};
/**
 * Requalify both full original APIs/native bindings and all sixteen fresh stock ABI/mode installations.
 *
 * @param control - Independently collected actual original package metadata and stock observations.
 */
export function checkPerlCursorControl(control)
{
	const old=originalPerlCursor(),c=perlCursorContracts();keys(control,["schemaVersion","scope","product","sources","provenance","records","stock"]);assert.deepEqual([control.schemaVersion,control.scope,control.product,control.sources],[1,perlCursorScope,corpusCandidate,{contracts: perlCursorContractsHash}]);assert.deepEqual(control.provenance,{acceptance: perlCursorAuthority,hosted: {run: oldProducer.run,job: oldProducer.job,verifier: oldProducer.verifier,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.uploads,verification: originalCursorReplayPin});keys(control.records,routes);keys(control.stock,routes);for(const route of routes)
	{
		const r=control.records[route];keys(r,["data","opened"]);keys(r.data,["configuration","receipt","api","evidence","component"]);checkStockPerlCursorData(r.data,route);assert.equal(hash(r.opened),c.metadata[route].opened);checkStockPerlCursorReceipt(control.stock[route],r.opened,corpusCandidate,route);
	}return control;
}
/**
 * Require four actual full cold builds, eight disjoint roots and every repaired stock installation, not historical observations alone.
 *
 * @param control - Independently requalified original actual release and consumer acceptance.
 * @param repaired - Actual repaired compiler/archive metadata and source-free stock observations.
 */
export function checkPerlCursorRepair(control,repaired)
{
	checkPerlCursorControl(control);keys(repaired,["schemaVersion","scope","product","verifier","sources","provenance","records","stock"]);assert.deepEqual([repaired.schemaVersion,repaired.scope,repaired.product,repaired.verifier],[1,perlCursorScope,product,p.verifier]);assert.equal(hash(repaired.sources),perlCursorSourceRecipe);assert.deepEqual(repaired.provenance,perlCursorHosted);keys(repaired.records,routes);keys(repaired.stock,routes);const roots=new Set(),groups={};for(const route of routes)
	{
		const r=repaired.records[route];keys(r,["data","opened","group","captures"]);keys(r.data,["configuration","manifest","receipt","api","evidence","component"]);const {manifest,...actual}=r.data;assert.ok(manifest);assert.deepEqual(actual,control.records[route].data);assert.deepEqual(r.opened,control.records[route].opened);assert.equal(r.captures.length,2);for(const [i,c]of r.captures.entries())
		{assert.deepEqual([c.route,c.pass],[route,["first","second"][i]]);assert.deepEqual(c.perls,r.group.perls);checkPerlCursorCapture(c,r.data,r.opened,roots);}assert.deepEqual(r.group,{product,verifier: p.verifier,route,sources: repaired.sources,perls: r.captures[0].perls,trials: r.captures.map(c=>({capture: hash(c),semantic: hash(r.data),opened: hash(r.opened)}))});groups[route]=hash(r.group);checkStockPerlCursorReceipt(repaired.stock[route],r.opened,product,route);assert.equal(repaired.stock[route].template,control.stock[route].template);for(const [i,e]of repaired.stock[route].executions.entries())for(const [j,run]of e.runs.entries())assert.deepEqual(Object.keys(run.files).sort(),Object.keys(control.stock[route].executions[i].runs[j].files).sort());
	}assert.equal(roots.size,8);assert.equal(hash(groups),perlCursorHosted.comparison);return repaired;
}
/**
 * Repetition across four protocols, ABIs, XS modes, compiler builds and physical placements adds no extra signature credit.
 *
 * @param control - Actual independently accepted original release and consumer evidence.
 * @param repaired - Actual independently accepted repaired compiler and consumer evidence.
 * @param occupied - Previously credited matrix positions.
 */
export function perlCursorCases(control,repaired,occupied)
{
	checkPerlCursorRepair(control,repaired);const cases=routes.map(route=>"perl/iterator/"+route+"/signature");for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
