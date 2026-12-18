/** @file Compare installed SDKs against independent native calls, not against an archive filename. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackSdkFailures} from "./candidate-callback-sdk-verdict.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const pins={
	"c-callables": "16685fcc72f47e8494745549c219d02031535020ca59d43f09f55776851f3999"
	, "c-structured-callables": "86bc64a1d89a4c142ead6078b739ecd8b31156bedf168569863a349296009877"
	, "cpp-callables": "811ac357fca88a514add3d66978c8ca156ce3ba4d294ce08e6b5f5a74e025fa1"
	, "cpp-structured-callables": "04cf4aa809609918b0a4998c2e2e4251619092a597c43c834dd5bfafc738c466"
};
/**
 * Validate both installed interfaces and compare every route with the original earlier SDK.
 *
 * @param suite - Candidate callback SDK.
 * @param earlier - Raw earlier receipt with independently verified caller and positions.
 * @param r - Original CI reconciliation plus fresh CMake and pkg-config consumers.
 * @param control - Verify the earlier control without accepting it as repaired evidence.
 */
export function compareNativeSdkDeliveries(suite,earlier,r,control=false)
{
	assert.ok(Object.hasOwn(pins,suite));assert.equal(sha256(earlier),pins[suite]);
	const old=JSON.parse(earlier),routes=["ordinary-source","reviewed-ir"];
	assert.equal(r.scope,control?"historical-native-sdk-control":"repaired-installed-native-sdk");
	assert.equal(r.product,control?old.product:workshopPackageProduct);assert.equal(r.suite,suite);
	assert.deepEqual(r.observedPositions,old.observedPositions);assert.match(r.log,/^[a-f0-9]{64}$/u);
	assert.deepEqual(Object.keys(r.installs).sort(),routes);assert.deepEqual(Object.keys(r.routes).sort(),routes);
	const rows=routes.map(route=>{
		const a=old.routes[route],b=r.routes[route],trial=r.installs[route],libraries=Object.keys(a.selected).sort();
		assert.deepEqual(Object.keys(b).sort(),Object.keys(a).sort());assert.deepEqual(Object.keys(b.selected).sort(),libraries);
		for(const stable of ["route","source","model","binding","header","caller","checks","stdout"])assert.deepEqual(b[stable],a[stable]);
		assert.deepEqual(callbackSdkFailures(trial,{...b,path: route,libraries},suite),[]);
		for(const obs of [trial.buildTree,...Object.values(trial.installed),...Object.values(trial.relocated)])assert.deepEqual(obs.selected,b.selected);
		return {route,earlier: a.archive.sha256,repaired: b.archive.sha256,changed: Object.keys(a).filter(k=>k!=="deployments"&&canonicalJson(a[k])!==canonicalJson(b[k])).sort()};
	});
	if(control)assert.ok(rows.every(row=>row.changed.length===0));
	return {earlierProduct: old.product,earlierUpload: old.hosted.upload,rows};
}
