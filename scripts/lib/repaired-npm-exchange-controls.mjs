/** @file Compare fresh installations with original named npm callers without hiding behavioral differences. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const exchangeParents={
	ticket: "bbff69c4d9434328f0af824306fa2e68cec2a9fad3a88190fc9d0a5d3f7f72cf"
	, tariff: "41128c0e74211ee2c4563c5de337cb3118ee63884029462704e3c36057a20256"
	, "application-callbacks": "d024cfa693c2659912f36d86d1815073d4f8ce9a32a06d40f3ee92e2ee321026"
};
/**
 * Retain local engine versions; require the same public results, package graphs, and deployed bytes.
 *
 * @param original - Authenticated hosted public-name calls for one route and caller.
 * @param local - Calls executed again from the downloaded handoff.
 */
export function compareExchangeInstall(original,local)
{
	const adjusted=structuredClone(local),versions={};
	assert.deepEqual(Object.keys(local.browsers).sort(),["plain","react"]);
	for(const kind of ["plain","react"])
	{
		const row=adjusted.browsers[kind],prior=original.browsers[kind];
		assert.deepEqual(row.first,row.relocated);assert.deepEqual(prior.first,prior.relocated);
		assert.deepEqual(Object.keys(row.first).sort(),["chromium","firefox","webkit"]);
		for(const [engine,v] of Object.entries(row.first))
		{
			assert.match(v.version,/^\d+(?:\.\d+)+$/u);versions[engine]??=v.version;assert.equal(versions[engine],v.version);
			for(const phase of ["first","relocated"])row[phase][engine].version=prior[phase][engine].version;
		}
	}
	assert.deepEqual(adjusted,original);
	return {receipt: local.receipt,versions,local: sha256(canonicalJson(local)),hosted: sha256(canonicalJson(original))};
}
