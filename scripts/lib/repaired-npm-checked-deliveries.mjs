/** @file Relate the named npm callback calls to the earlier packages and the repaired ecosystem's shared runtime. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {namedCallbackPositions} from "./successor-npm-checked-positions.mjs";
const earlierPins={
	"callback-subtype": "3ef94ab14315cba61710c132ee2c76558d51e61eb578148580ca553fbf2a0877"
	, "callback-checked-record": "8488bca2b757eae17aa64b5ee8949e78ab44df898f09db746f7ac4eae46f8444"
};
/**
 * Compare both route-specific packages, declarations, callers and actual public results.
 *
 * @param record - New original upload and independently checked client installations.
 * @param earlierRaw - Earlier authenticated upload receipt for the same suite.
 * @param parentRaw - Already replayed shared Node runtime for this repaired release.
 */
export function compareCheckedDeliveries(record,earlierRaw,parentRaw)
{
	assert.ok(Object.hasOwn(earlierPins,record.suite));assert.equal(sha256(earlierRaw),earlierPins[record.suite]);assert.equal(sha256(parentRaw),"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438");
	const old=JSON.parse(earlierRaw),parent=JSON.parse(parentRaw);assert.equal(parent.product,record.candidate);
	assert.deepEqual(namedCallbackPositions(record,true),namedCallbackPositions(old));
	const runtime=parent.documents["npm-direct-corpus"].results.records,rows=[];
	for(const [i,row] of record.named.routes.entries())
	{
		const earlier=old.named.routes[i],anchor=runtime[i];assert.equal(earlier.route,row.route);assert.equal(anchor.path,row.route==="ordinary"?"ordinary-source":"reviewed-ir");assert.equal(anchor.runtime,row.facts.runtime);
		const project=(v,r)=>({...r.facts,sources: v.named.sources,inputs: v.base.inputs,node: r.clients.profiles["node-javascript"].observation,typescript: r.clients.profiles["node-typescript"].result});
		const a=project(old,earlier),b=project(record,row);assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
		rows.push({route: row.route,earlier: a.component,repaired: b.component,changed: Object.keys(b).filter(k=>canonicalJson(a[k])!==canonicalJson(b[k])).sort()});
	}
	return {earlierUpload: old.hosted.upload,earlierProduct: old.candidate,repairedBuild: parent.hosted.artifact.id,rows};
}
