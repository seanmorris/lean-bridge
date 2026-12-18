/** @file An installed callback's enclosing Lean export has a separate, observable result. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {positiveSource,resultClients} from "./candidate-portable-subtype-result.mjs";
import {checkPortableCheckedObservations} from "./candidate-portable-checked.mjs";
import {verifiedPortableRepairCases} from "./repaired-portable-receipts.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {weightClients,weightSite,weightSource} from "./repaired-weighted-field.mjs";

export const resultProbes={python: {ext: "py",digest: "7b57112de4d3cc03ff42ba5942383cda820f30442b2cab34274bf117b6393872"},...resultClients};
/**
 * Pin the probes that inspect the outer return (wide value, invalid input and recovery)
 * separately from checks that exercise only the internal callback.
 *
 * @param host - Downstream package manager and call syntax.
 * @param row - Previously verified installations on one author route.
 * @param [field] - Inspect the original weighted-record client rather than the separate direct-result probe.
 */
export function installedExportReturns(host,row,field=false)
{
	const traces=v=>host==="python"?v[host]:[v[host]],observed=traces(row.runs),local=traces(row.local);
	if(host==="python")assert.deepEqual(observed.map(t=>t.version),["3.11.18","3.12.16"]);
	assert.equal(local.length,observed.length);return observed.map((t,i)=>{
		const probe=field?t.source:t.bounds;
		assert.deepEqual([probe,t.archive],[(field?weightClients:resultProbes)[host].digest,row.packages[host].archive]);
		checkPortableCheckedObservations(field?"callback-checked-record":"callback-subtype",host,t);comparePortableInstalls(host,t,local[i]);
		return {floor: host==="python"?t.version:host,archive: t.archive,probe,observations: sha256(canonicalJson(t.observations))};
	});
}
/**
 * Join the actual shipped outer result declaration to existing verified named installs.
 *
 * @param raw - Authenticated parent, including independent replay of the six installations.
 * @param r - Witness from reopening the two original ZIPs and the six packages inside them.
 * @param [field] - Count only the nested Subtype field of the checked-record packages.
 */
export function repairedPortableResultCases(raw,r,field=false)
{
	verifiedPortableRepairCases(field?"callback-checked-record":"callback-subtype",raw);const p=JSON.parse(raw),ids=[];
	assert.deepEqual([r.scope,r.product,r.parent,r.source],[field?"repaired-positive-subtype-field":"repaired-positive-subtype-export-result",p.candidate,sha256(raw),field?weightSource:positiveSource]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	for(const [route,w] of Object.entries(r.routes))
	{
		const row=p.routes[route],u=p.uploads[route];
		assert.deepEqual([w.upload,w.model,w.binding,w.receipt],[u.id,row.model,row.binding,row.receipt]);
		assert.deepEqual(w.site,field?weightSite:{declaration: "lean:CallbackSubtypes.callHost",position: "result",carrier: {kind: "primitive",name: "nat"},refinement: {kind: "subtype",constructor: null}});
		assert.deepEqual(Object.keys(w.clients).sort(),Object.keys(resultProbes).sort());
		for(const h of Object.keys(resultProbes))
		{assert.deepEqual(w.clients[h],installedExportReturns(h,row,field));ids.push([h,"subtype",route==="ordinary"?"ordinary-source":"reviewed-ir",field?"field":"result"].join("/"));}
	}
	return ids.sort();
}
