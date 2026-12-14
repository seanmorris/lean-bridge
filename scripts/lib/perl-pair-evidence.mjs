/** @file Complete compiler/native metadata and independent three-package stock applications qualify exactly two Perl host-field positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {originalPerlPair,originalPairReplayPin} from "./perl-pair-original.mjs";
import {perlPairProducer as oldProducer,pairRoutes as routes,primaryPairRoutes as primary} from "./candidate-perl-pair-replay.mjs";
import {perlPairAuthority,perlPairContracts,perlPairContractsHash,checkStockPerlPairData} from "./stock-perl-pair.mjs";
import {checkPerlPairCapture,checkPerlPairRefusal,perlPairSourceRecipe,perlPairOpenedPins} from "./repaired-perl-pair.mjs";
import {repairedPerlPairProducer as p} from "./repaired-perl-pair-origin.mjs";
import {checkStockPerlPairReceipt} from "./stock-perl-pair-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,names)=>assert.deepEqual(Object.keys(v).sort(),[...names].sort());
export const perlPairScope="independent-installed-perl-host-fields";
export const perlPairHosted={
	hosted: {run: p.run,job: p.job,verifier: p.verifier,attempt: 1}
	, log: "3ee40027dfd15784668be1cede456db7dbbace0fc554e209efd98e224d58d3df"
	, comparison: "3e88d39d840dba2f13ba70202ed5c96218a5760cba9fa1cdaf6dedebee853c83"
	, uploads: {
		"ordinary-source": {id: 16761925569,bytes: 51899474,digest: "sha256:20a7a7fc6e656bffb32d4d29f5a9d39b5d16fbc94c76bf1b0a689b24b157f849"}
		, "reviewed-ir": {id: 16759714942,bytes: 51941800,digest: "sha256:712b8504901df7f196431fc10a1c97db34120d003d04904f9093d7df8ab8c986"}
		, peer: {id: 16760941052,bytes: 51668056,digest: "sha256:4eb067908b8388c53133093b0b32cb7f2ad321f0b9e7a7d65a69533d815f0a0b"}
	}
};
/**
 * Check both original complete Gauge authors and Inspector with every real stock Perl ABI and XS mode.
 *
 * @param control - Independently collected exact original metadata/archives and source-free stock executions.
 */
export function checkPerlPairControl(control)
{
	const old=originalPerlPair(),contracts=perlPairContracts();keys(control,["schemaVersion","scope","product","sources","provenance","records","stock"]);assert.deepEqual([control.schemaVersion,control.scope,control.product,control.sources],[1,perlPairScope,corpusCandidate,{contracts: perlPairContractsHash}]);assert.deepEqual(control.provenance,{acceptance: perlPairAuthority,hosted: {run: oldProducer.run,job: oldProducer.job,verifier: oldProducer.verifier,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.uploads,verification: originalPairReplayPin});keys(control.records,routes);keys(control.stock,primary);for(const route of routes)
	{
		const r=control.records[route];keys(r,["data","opened"]);keys(r.data,["configuration","receipt","api","evidence","component"]);checkStockPerlPairData(r.data,route);assert.equal(hash(r.data),contracts.metadata[route].data);assert.equal(hash(r.opened),perlPairOpenedPins[route]);
	}for(const route of primary)checkStockPerlPairReceipt(control.stock[route],control.records[route].opened,control.records.peer.opened,corpusCandidate,route);return control;
}
/**
 * Require six genuine cold captures, a fresh semantic field-order refusal, fourteen unique roots and all repaired stock installations.
 *
 * @param control - Independently requalified complete original release and stock applications.
 * @param repaired - Actual repaired compiler/archive metadata and source-free stock observations.
 */
export function checkPerlPairRepair(control,repaired)
{
	checkPerlPairControl(control);keys(repaired,["schemaVersion","scope","product","verifier","sources","provenance","records","stock"]);assert.deepEqual([repaired.schemaVersion,repaired.scope,repaired.product,repaired.verifier],[1,perlPairScope,product,p.verifier]);assert.equal(hash(repaired.sources),perlPairSourceRecipe);assert.deepEqual(repaired.provenance,perlPairHosted);keys(repaired.records,routes);keys(repaired.stock,primary);const roots=new Set(),groups={};for(const route of routes)
	{
		const r=repaired.records[route],expected=["data","opened","group","captures",...route==="reviewed-ir"?["refusal"]:[]];keys(r,expected);keys(r.data,["configuration","manifest","receipt","api","evidence","component"]);const {manifest,...actual}=r.data;assert.ok(manifest);assert.deepEqual(actual,control.records[route].data);assert.deepEqual(r.opened,control.records[route].opened);assert.equal(r.captures.length,2);for(const [i,c]of r.captures.entries())
		{assert.deepEqual([c.route,c.pass],[route,["first","second"][i]]);assert.deepEqual(c.perls,r.group.perls);checkPerlPairCapture(c,r.data,r.opened,roots);}if(route==="reviewed-ir")checkPerlPairRefusal(r.refusal,roots);assert.deepEqual(r.group,{product,verifier: p.verifier,route,sources: repaired.sources,perls: r.captures[0].perls,trials: r.captures.map(c=>({capture: hash(c),semantic: hash(r.data),opened: hash(r.opened)})),...r.refusal?{refusal: hash(r.refusal)}:{}});groups[route]=hash(r.group);
	}assert.equal(roots.size,14);assert.equal(hash(groups),perlPairHosted.comparison);for(const route of primary)
	{
		checkStockPerlPairReceipt(repaired.stock[route],repaired.records[route].opened,repaired.records.peer.opened,product,route);assert.deepEqual(repaired.stock[route].templates,control.stock[route].templates);for(const [i,e]of repaired.stock[route].executions.entries())for(const [j,run]of e.runs.entries())assert.deepEqual(Object.keys(run.files).sort(),Object.keys(control.stock[route].executions[i].runs[j].files).sort());
	}return repaired;
}
/**
 * All three packages, repeated builds, interpreter/XS variants and public call orders still demonstrate only these two fields.
 *
 * @param control - Actual independently collected original release/stock acceptance.
 * @param repaired - Actual independently collected repaired compiler/stock acceptance.
 * @param occupied - Already credited matrix positions.
 */
export function perlPairCases(control,repaired,occupied)
{
	checkPerlPairRepair(control,repaired);const cases=primary.map(route=>"perl/host-object/"+route+"/field");for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
