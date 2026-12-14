/** @file Authenticate the two distinct original Perl checked-callback suites and all their first-attempt uploads. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {callbackUploads} from "./candidate-callback-upload-origin.mjs";
export const perlCheckedKinds=["fin","subtype"],perlCheckedRoutes=["ordinary","reviewed"];
export const perlCheckedOriginalPins={
	fin: {hash: "e1bc00e6fe91647d250d42d31b71e5e26ec4343a7b620c99b2bd8b1922b36250",run: 48264298767,job: 148165677273}
	, subtype: {hash: "a852512a1d58f4ae611b13b3b8c9e5d2155655080cc8ce35b2e347227e203efb",run: 48261845236,job: 148157415192}
};
export const perlCheckedOriginalVerifier="5c3986a1040b6bd33196d66181d4b41beb7b91d4";
/**
 * Read the complete independently verified original callback authority, not a direct Fin signature.
 *
 * @param kind - Fin fields/arguments or Subtype callback arguments/results.
 */
export function perlCheckedOriginal(kind)
{
	assert.ok(perlCheckedKinds.includes(kind));const pin=perlCheckedOriginalPins[kind],raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/perl-callback-"+kind+".json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),pin.hash);assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[1,"installed-perl-callback-"+kind,corpusCandidate,perlCheckedOriginalVerifier,pin.run,pin.job,1]);assert.deepEqual(r.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(r.trials[0].packs,r.trials[1].packs);return r;
}
/**
 * Bind the terminal job and exact original package/control upload events before downloading anything.
 *
 * @param kind - Required original checked-callback suite.
 */
export function fetchPerlCheckedOriginal(kind)
{
	const old=perlCheckedOriginal(kind),pin=perlCheckedOriginalPins[kind],origin=callbackUploads({verifier: perlCheckedOriginalVerifier,run: pin.run,job: pin.job,tag: "perl-callback-"+kind,workflow: "candidate-perl-checked-callbacks.yml",title: "Installed CPAN checked callbacks",setup: ["Check out the verifier","Check out the immutable candidate","Check immutable Perl caller and both author inputs","Verify or build four version and threading combinations"],execution: "Run both clean builds and the relocated Perl callers"},key=>key==="control"?"Retain comparison, original callers' TAP and all CPAN install traces":"Retain "+key.replace("-"," ")+" CPAN package set");assert.deepEqual(origin.pins,old.hosted.uploads);assert.equal(sha256(origin.log),old.log);return {old,...origin};
}
