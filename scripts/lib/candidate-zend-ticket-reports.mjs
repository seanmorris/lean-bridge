/** @file Check the exact observable Ticket contract, not merely the number of passing cases. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
export const ticketTrees={ordinary: "f665a78126b9de79ad6c69c552e7ea3c5b2ef4670d72a1f1512556ef639d488f",reviewed: "7b0733f68de8559e169a1a05d2bd85d98ca35c2f7ba54ed48aaba1cefe0eacc7"};
const app="@example/tariff-quotes",rt="@lean-bridge/php-wasm-copied-runtime",composer="example/tariff-quotes";
/**
 * Reject missing observations, substituted archives, or manual runtime dependencies.
 *
 * @param q - Consumer report from one named installation.
 * @param options - Independent observations from the release and caller sources.
 * @param options.route - Ordinary or reviewed authoring route.
 * @param options.receipt - Hash of the canonical package-set receipt.
 * @param options.archives - Original archive hashes by role.
 * @param options.caller - Hash of the PHP client.
 * @param options.driver - Hash of the JavaScript interpreter driver.
 * @param options.apiSha1 - Checksum of the Composer distribution ZIP.
 * @param options.npmIntegrity - SHA-512 integrity strings for both npm tarballs.
 */
export function checkTicketReport(q,{route,receipt,archives,caller,driver,apiSha1,npmIntegrity})
{
	assert.deepEqual([q.scope,q.candidate,q.route,q.tree,q.receipt,q.archives,q.caller,q.driver],
		["php-wasm-ticket-named-install",corpusCandidate,route,ticketTrees[route],receipt,archives,caller,driver]);
	assert.deepEqual(q.npm.direct,{[app]: "1.0.0"});assert.deepEqual(q.composer.direct,{[composer]: "1.0.0"});
	const p=q.npm.packages,c=q.composer.packages;
	assert.deepEqual(Object.keys(p).sort(),[app,rt,"php-wasm"].sort());
	assert.deepEqual(Object.keys(c).sort(),["brick/math",composer].sort());
	assert.deepEqual([p[app].version,p[app].sha256,p[rt].sha256,p["php-wasm"].version,p["php-wasm"].integrity],
		["1.0.0",archives.component,archives.runtime,"0.1.0",copiedEngineIntegrity]);
	assert.match(p[rt].version,/^0\.0\.0-copied1\.[0-9a-f]{64}$/u);
	for(const [name,key] of [[app,"component"],[rt,"runtime"]])assert.equal(p[name].integrity,npmIntegrity[key]);
	assert.equal(p["php-wasm"].sha256,"b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e");
	for(const pkg of Object.values(p))assert.ok(Number.isSafeInteger(pkg.files) && pkg.files>0);
	assert.deepEqual(c[composer],{version: "1.0.0",shasum: apiSha1});
	assert.deepEqual(c["brick/math"],{version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"});
	const expected=[];
	for(const strict of [true,false])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const host of ["Node","Chromium"])
		expected.push({host,strict,mode,loading,observed: [["0","42","42"],["71","4294967295","4294967295"]]});
	assert.deepEqual(q.runs,expected,"all sixteen host/mode/boundary/recovery observations must match");
}
