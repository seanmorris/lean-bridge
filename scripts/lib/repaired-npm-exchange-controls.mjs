/** @file Compare fresh installations with original named npm callers without hiding behavioral differences. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {npmExchangePins} from "./successor-npm-exchange-positions.mjs";
export const exchangeParents=Object.fromEntries(Object.entries(npmExchangePins).map(([s,[pin]])=>[s,pin]));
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
/**
 * Reconstruct the compact transcript hash from the authenticated hosted calls and recorded local versions.
 *
 * @param original - Hosted consumer transcript.
 * @param compact - Result of running the two named installations independently.
 */
export function checkExchangeInstallReceipt(original,compact)
{
	const again=structuredClone(original);assert.deepEqual(Object.keys(compact.versions).sort(),["chromium","firefox","webkit"]);
	for(const row of Object.values(again.browsers))for(const phase of [row.first,row.relocated])
		for(const [engine,e] of Object.entries(phase))e.version=compact.versions[engine];
	assert.deepEqual(compact,compareExchangeInstall(original,again));
}
