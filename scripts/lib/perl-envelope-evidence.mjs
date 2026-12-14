/** @file Keep full actual compiler metadata and independent stock installations for precisely two recursive Envelope field positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {verifyPerlEnvelopeReceipt} from "./candidate-perl-envelope-receipt.mjs";
import {envelopeReinstallVerification} from "./candidate-perl-envelope-origin.mjs";
import {checkPerlEnvelopeData,perlEnvelopeAuthority,perlEnvelopeContracts,perlEnvelopeContractHash,perlEnvelopeOpenedPins} from "./stock-perl-envelope.mjs";
import {perlEnvelopeRoutes as routes} from "./repaired-perl-envelope.mjs";
import {checkStockPerlEnvelopeReceipt} from "./stock-perl-envelope-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,names)=>assert.deepEqual(Object.keys(v).sort(),[...names].sort());
export const perlEnvelopeScope="independent-installed-perl-envelope";
export const perlEnvelopeSourceRecipe="2375f9acabf4e1ecd14ae644efe4e268b6d092adfeba7170beb7ea9b46ace4db";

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
