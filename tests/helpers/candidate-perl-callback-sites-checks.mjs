/** @file Count only callback directions and fields exercised through installed Perl APIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {callbackFinReviewedIr} from "./callback-fin-fixture.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {independentSubtypeReview,reviewPath} from "../../scripts/lib/candidate-independent-subtype.mjs";
import {perlCheckedCallbackSites} from "../../scripts/lib/candidate-perl-callback-sites.mjs";

const frozen=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
for(const kind of ["fin","subtype"])test("Perl "+kind+" counts only directions and fields exercised through the installed API",()=>{
	const original=frozen("tests/fixtures/callback-"+kind+"-consumers/perl.pl");
	const ir=kind==="fin"?callbackFinReviewedIr():independentSubtypeReview(frozen(reviewPath));
	const {sites}=perlCheckedCallbackSites(kind,ir,original);
	assert.deepEqual(Object.keys(sites).sort(),kind==="fin"?["callback-parameter","field"]:["callback-parameter","callback-result","result"]);
	assert.equal(sites.parameter,undefined);if(kind==="fin")assert.equal(sites["callback-result"],undefined);
	else assert.equal(sites.result.declaration,"lean:CallbackSubtypes.callHost");
	assert.throws(()=>perlCheckedCallbackSites(kind,ir,Buffer.concat([original,Buffer.from("# changed caller")])));
	const wrong=structuredClone(ir);wrong.declarations=[];assert.throws(()=>perlCheckedCallbackSites(kind,wrong,original));
});
