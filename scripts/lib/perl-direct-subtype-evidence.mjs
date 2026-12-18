/** @file Keep full actual compiler metadata and independent stock installations for precisely two direct Subtype parameter positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {directSubtypeKeys} from "./candidate-direct-subtype-receipts.mjs";
import {checkPerlDirectSubtypeData,perlDirectSubtypeAuthority,perlDirectSubtypeContracts,perlDirectSubtypeContractHash,perlDirectSubtypeOpenedPins} from "./stock-perl-direct-subtype.mjs";
import {checkPerlDirectSubtypeCapture,perlDirectSubtypeRoutes as routes} from "./repaired-perl-direct-subtype.mjs";
import {repairedPerlDirectSubtypeProducer as p} from "./repaired-perl-direct-subtype-origin.mjs";
import {checkStockPerlDirectSubtypeReceipt} from "./stock-perl-direct-subtype-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,names)=>assert.deepEqual(Object.keys(v).sort(),[...names].sort());
export const perlDirectSubtypeScope="independent-installed-perl-direct-subtype";
export const perlDirectSubtypeSourceRecipe="c738a80d9426613ed9c030201b10df21a0b556697cebc79ac453f84150c28a19";
export const perlDirectSubtypeHosted={
	hosted: {run: p.run,job: p.job,verifier: p.verifier,attempt: 1}
	, log: "51cc55d5107570a75347df919ab166ecce9f3bc7fb6f46d55456699988c2dfc2"
	, comparison: "b9fefc98387fb660215c09652ef52ac7073e60daf2a69c7cd312b06fbc6de324"
	, uploads: {
		"ordinary-source": {bytes: 52033963,digest: "sha256:6f02b967c3e2fd25c61472abfe0873c31ba9176323f6d5a9c5f4536f7aa5cb03",id: 16751414484}
		, "reviewed-ir": {bytes: 52136259,digest: "sha256:b7124b23b24fdf9e18626dda4f4a85664626dbb7e9409f31923905377532b7f0",id: 16751612136}
	}
};
/** Recheck the independently accepted original twelve-export CPAN authority, not a callback or other language's receipt. */
export function originalPerlDirectSubtype()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/perl-direct-subtype.json",import.meta.url)),old=JSON.parse(raw);assert.equal(sha256(raw),perlDirectSubtypeAuthority);assert.equal(raw.toString(),canonicalJson(old));assert.deepEqual(directSubtypeKeys(old,"perl"),routes.map(r=>"perl/subtype/"+r+"/parameter"));return old;
}
/**
 * Preserve exact original replay/producer authority, full actual models and every real original stock application.
 *
 * @param control - Independently collected original full CPAN acceptance.
 */
export function checkPerlDirectSubtypeControl(control)
{
	const old=originalPerlDirectSubtype(),contracts=perlDirectSubtypeContracts();keys(control,["schemaVersion","scope","product","sources","provenance","records"]);assert.deepEqual([control.schemaVersion,control.scope,control.product,control.sources],[1,perlDirectSubtypeScope,corpusCandidate,{contracts: perlDirectSubtypeContractHash}]);assert.deepEqual(control.provenance,{acceptance: perlDirectSubtypeAuthority,hosted: old.hosted,log: old.log,comparison: old.comparison,uploads: Object.fromEntries(routes.map(r=>[r,old.records[r].upload])),verification: {run: 48389530432,job: 148609182919,artifact: 16329910171,zip: "sha256:c74a870d6cb795ec6317c6e76d28ab273584075ac3a9d000a3d3a9ab48b14d03",bytes: 12356,log: "72d4c48eb7f143c80508da38ab7acb04a2639852b9aba38ea052bf169eda9c98"}});keys(control.records,routes);for(const route of routes)
	{
		const row=control.records[route];keys(row,["data","opened","stock"]);keys(row.data,["model","component","configuration","receipt","review"]);checkPerlDirectSubtypeData(row.data,route);assert.equal(hash(row.data),contracts.releases[route].data);assert.equal(hash(row.opened),perlDirectSubtypeOpenedPins[route]);checkStockPerlDirectSubtypeReceipt(row.stock,row.opened,corpusCandidate,route);
	}return control;
}
/**
 * Verify all four actual cold invocations, all eight distinct private roots and every independently installed repaired package.
 *
 * @param control - Independently requalified original stock acceptance.
 * @param repaired - Actual repaired full compiler data/captures and stock acceptance.
 */
export function checkPerlDirectSubtypeRepair(control,repaired)
{
	checkPerlDirectSubtypeControl(control);keys(repaired,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([repaired.schemaVersion,repaired.scope,repaired.product,repaired.verifier],[1,perlDirectSubtypeScope,product,p.verifier]);assert.equal(hash(repaired.sources),perlDirectSubtypeSourceRecipe);assert.deepEqual(repaired.provenance,perlDirectSubtypeHosted);keys(repaired.records,routes);const roots=new Set(),groups={};for(const route of routes)
	{
		const row=repaired.records[route];keys(row,["data","group","captures","opened","stock"]);keys(row.data,["model","component","configuration","receipt","review","manifest"]);const {manifest,...actual}=row.data;assert.ok(manifest);assert.deepEqual(actual,control.records[route].data);assert.deepEqual(row.opened,control.records[route].opened);assert.equal(row.captures.length,2);for(const [i,c] of row.captures.entries())
		{assert.deepEqual([c.route,c.pass],[route,["first","second"][i]]);assert.deepEqual(c.perls,row.group.perls);checkPerlDirectSubtypeCapture(c,row.data,row.opened,roots);}assert.deepEqual(row.group,{product,verifier: p.verifier,route,sources: repaired.sources,perls: row.captures[0].perls,trials: row.captures.map(c=>({capture: hash(c),semantic: hash(row.data),opened: hash(row.opened)}))});groups[route]=hash(row.group);checkStockPerlDirectSubtypeReceipt(row.stock,row.opened,product,route);for(const [i,e] of row.stock.executions.entries())for(const [j,t] of e.traces.entries())
		{assert.deepEqual(Object.keys(t["installed-files"]).sort(),Object.keys(control.records[route].stock.executions[i].traces[j]["installed-files"]).sort());}
	}assert.equal(roots.size,8);assert.equal(hash(groups),perlDirectSubtypeHosted.comparison);return repaired;
}
/**
 * Full API breadth, check/refusal totals, ABIs, XS modes, builds and placements never multiply these two parameter cases.
 *
 * @param control - Independent actual original acceptance.
 * @param repaired - Independent actual repaired compiler/installed acceptance.
 * @param occupied - Positions already accepted by other evidence.
 */
export function perlDirectSubtypeCases(control,repaired,occupied)
{
	checkPerlDirectSubtypeRepair(control,repaired);const cases=routes.map(r=>"perl/subtype/"+r+"/parameter");for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
