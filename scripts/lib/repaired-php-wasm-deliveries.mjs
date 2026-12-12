/** @file Compare each repaired wasm32 delivery with its original installed consumer results. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpWasmCorpusPositions,phpWasmInventory} from "./successor-php-wasm-observations.mjs";

/**
 * Check the public results and callers, and report byte changes without equating archive hashes
 * with semantic equivalence. An earlier release or a historical rehearsal may not enter this bundle.
 *
 * @param prior - Exact previously authenticated corpus of six packages.
 * @param suites - New hosted and independent downstream receipts, keyed by suite.
 * @param job - Run and job of the immutable repaired producer.
 */
export function repairedPhpWasmDeliveries(prior,suites,job)
{
	assert.equal(sha256(prior),"3dacadf88a3741c6fac713285d66ff9c36e4d5917cf65fe8f9627cae8607f3f2");
	const old=JSON.parse(prior),expected=phpWasmInventory(old),ids=new Set(),uploads=new Set(),logs=new Set(),deliveries=[];
	assert.deepEqual(Object.keys(suites).sort(),Object.keys(old.suites).sort());
	for(const [slug,{hosted,install}] of Object.entries(suites).sort(([a],[b])=>a.localeCompare(b)))
	{
		const ref=old.suites[slug],upload=hosted.hosted.upload;
		const sites=phpWasmCorpusPositions(slug,hosted,install,{...job,upload});assert.deepEqual(sites,ref.positions);
		for(const id of sites)ids.add(id);uploads.add(upload);logs.add(hosted.log);
		assert.equal(hosted.test,ref.hosted.test);
		for(const [i,row] of hosted.rows.entries())
		{
			const route=row.path,r=ref.hosted.rows[i];assert.deepEqual([route,row.sourceTree,row.binding,row.calls],[r.path,r.sourceTree,r.binding,r.calls]);
			const fresh=install.routes[route],previous=ref.install.routes[route];assert.deepEqual(fresh.callers,previous.callers);assert.deepEqual(fresh.runs,previous.runs);
			assert.deepEqual(fresh.graph.direct,previous.graph.direct);
			const project=(r,record)=>({packages: r.packages,runtime: r.runtime,receipt: r.receipt,set: r.set,model: r.model,graph: record.graph});
			const a=project(r,previous),b=project(row,fresh);deliveries.push({slug,route,earlier: r.receipt,repaired: row.receipt,changed: Object.keys(a).filter(k=>canonicalJson(a[k])!==canonicalJson(b[k])).sort()});
		}
	}
	assert.deepEqual([uploads.size,logs.size],[6,1]);const positions=[...ids].sort();assert.deepEqual(positions,expected);
	return {deliveries,positions};
}
