/** @file Keep full actual compiler metadata and independent stock installations for precisely two recursive Envelope field positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {verifyPerlEnvelopeReceipt} from "./candidate-perl-envelope-receipt.mjs";
import {envelopeReinstallVerification} from "./candidate-perl-envelope-origin.mjs";
import {checkPerlEnvelopeData,perlEnvelopeAuthority,perlEnvelopeContracts,perlEnvelopeContractHash,perlEnvelopeOpenedPins} from "./stock-perl-envelope.mjs";
import {checkPerlEnvelopeCapture,perlEnvelopeRoutes as routes} from "./repaired-perl-envelope.mjs";
import {repairedPerlEnvelopeProducer as p} from "./repaired-perl-envelope-origin.mjs";
import {checkStockPerlEnvelopeReceipt} from "./stock-perl-envelope-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,names)=>assert.deepEqual(Object.keys(v).sort(),[...names].sort());
export const perlEnvelopeScope="independent-installed-perl-envelope";
export const perlEnvelopeSourceRecipe="2375f9acabf4e1ecd14ae644efe4e268b6d092adfeba7170beb7ea9b46ace4db";
export const perlEnvelopeHosted={
	hosted: {run: p.run,job: p.job,verifier: p.verifier,attempt: 1}
	, log: "af5ad1f1de5f13bfca1dd7675c73dac35c92a28aee948b6dfb0b648a0a93a038"
	, comparison: "2d5b7bf532e5e1d371d2bf721e43a94bce6a4f0b73c7ec2c7291d50681031111"
	, uploads: {
		"ordinary-source": {bytes: 54237472,digest: "sha256:09abd7802354d894e3e8388b0e56224841d345bddd548a416316e9d468ffac88",id: 16756074798}
		, "reviewed-ir": {bytes: 54855378,digest: "sha256:39d1da4ad1afdf4e1a511f7454ffa6594a39fd6abbf6cbbd2c0c57708f389b0e",id: 16755054083}
	}
};

/** Recheck the independently accepted original eighteen-export CPAN authority, not a callback or other language's receipt. */
export function originalPerlEnvelope()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/perl-recursive-envelope.json",import.meta.url)),old=JSON.parse(raw);assert.equal(sha256(raw),perlEnvelopeAuthority);assert.equal(raw.toString(),canonicalJson(old));assert.deepEqual(verifyPerlEnvelopeReceipt(old),routes.map(r=>"perl/recursive/"+r+"/field"));return old;
}
/**
 * Preserve exact original replay/producer authority, full actual models and every real original stock application.
 *
 * @param control - Independently collected original full CPAN acceptance.
 */
export function checkPerlEnvelopeControl(control)
{
	const old=originalPerlEnvelope(),contracts=perlEnvelopeContracts();keys(control,["schemaVersion","scope","product","sources","provenance","records"]);assert.deepEqual([control.schemaVersion,control.scope,control.product,control.sources],[1,perlEnvelopeScope,corpusCandidate,{contracts: perlEnvelopeContractHash}]);assert.deepEqual(control.provenance,{acceptance: perlEnvelopeAuthority,hosted: old.hosted,log: old.log,comparison: old.comparison,uploads: Object.fromEntries(routes.map(r=>[r,old.records[r].upload])),verification: envelopeReinstallVerification});keys(control.records,routes);for(const route of routes)
	{
		const row=control.records[route];keys(row,["data","opened","stock"]);keys(row.data,["model","component","configuration","receipt","review"]);checkPerlEnvelopeData(row.data,route);assert.equal(hash(row.data),contracts.releases[route].data);assert.equal(hash(row.opened),perlEnvelopeOpenedPins[route]);checkStockPerlEnvelopeReceipt(row.stock,row.opened,corpusCandidate,route);
	}return control;
}
/**
 * Verify all four actual cold invocations, all eight distinct private roots and every independently installed repaired package.
 *
 * @param control - Independently requalified original stock acceptance.
 * @param repaired - Actual repaired full compiler data/captures and stock acceptance.
 */
export function checkPerlEnvelopeRepair(control,repaired)
{
	checkPerlEnvelopeControl(control);keys(repaired,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([repaired.schemaVersion,repaired.scope,repaired.product,repaired.verifier],[1,perlEnvelopeScope,product,p.verifier]);assert.equal(hash(repaired.sources),perlEnvelopeSourceRecipe);assert.deepEqual(repaired.provenance,perlEnvelopeHosted);keys(repaired.records,routes);const roots=new Set(),groups={};for(const route of routes)
	{
		const row=repaired.records[route];keys(row,["data","group","captures","opened","stock"]);keys(row.data,["model","component","configuration","receipt","review","manifest"]);const {manifest,...actual}=row.data;assert.ok(manifest);assert.deepEqual(actual,control.records[route].data);assert.deepEqual(row.opened,control.records[route].opened);assert.equal(row.captures.length,2);for(const [i,c] of row.captures.entries())
		{assert.deepEqual([c.route,c.pass],[route,["first","second"][i]]);assert.deepEqual(c.perls,row.group.perls);checkPerlEnvelopeCapture(c,row.data,row.opened,roots);}assert.deepEqual(row.group,{product,verifier: p.verifier,route,sources: repaired.sources,perls: row.captures[0].perls,trials: row.captures.map(c=>({capture: hash(c),semantic: hash(row.data),opened: hash(row.opened)}))});groups[route]=hash(row.group);checkStockPerlEnvelopeReceipt(row.stock,row.opened,product,route);for(const [i,e] of row.stock.executions.entries())for(const [j,t] of e.traces.entries())
		{assert.deepEqual(Object.keys(t["installed-files"]).sort(),Object.keys(control.records[route].stock.executions[i].traces[j]["installed-files"]).sort());}
	}assert.equal(roots.size,8);assert.equal(hash(groups),perlEnvelopeHosted.comparison);return repaired;
}
/**
 * Full API breadth, check/refusal totals, ABIs, XS modes, builds and placements never multiply these two field cases.
 *
 * @param control - Independent actual original acceptance.
 * @param repaired - Independent actual repaired compiler/installed acceptance.
 * @param occupied - Positions already accepted by other evidence.
 */
export function perlEnvelopeCases(control,repaired,occupied)
{
	checkPerlEnvelopeRepair(control,repaired);const cases=routes.map(r=>"perl/recursive/"+r+"/field");for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
