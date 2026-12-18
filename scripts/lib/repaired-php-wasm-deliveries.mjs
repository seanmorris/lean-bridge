/** @file Compare each repaired wasm32 delivery with its original installed consumer results. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpWasmCorpusPositions,phpWasmInventory} from "./successor-php-wasm-observations.mjs";
import {repairedPhpWasmJob} from "./successor-php-wasm-origin.mjs";

const jobLog="7670b0cead8f4f0d59b255885dd3e356c4e53803945a32a6d31a7ef0e607071b";
const archives={
	"aliases": [16620779685,7861684,"sha256:0b6a4308f6c44c625a0f3d338de21866ebdb0cee70ce5bff10093fb68071f8cc"]
	, "callables": [16621445613,7996859,"sha256:ea94bf196882c04154b7e0ab31328fb937a9f7def519704f3b0102fe3461cd2d"]
	, "collections": [16621171130,12030627,"sha256:cf65b517924ff977de8ec6221c3092ca4c019723e1104cdc7034edd40130f6a9"]
	, "compounds": [16621380710,8176435,"sha256:928a7c81d12d99d96e51fea5a7b0c8aef052e10e4ef3824d5a0034b9dfbac9cf"]
	, "structured-callables": [16621136532,7885705,"sha256:cd13b889421581dbf4c26750160d5b8644c1cae4921aa12ba17c1ac9d4d6ee23"]
	, "variants": [16620769739,7832151,"sha256:74a3f49599677a97b5474841dcb1f0340fe105fd374958acb4c77e553ccbc4db"]
};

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
	for(const [slug,{hosted,install,positions}] of Object.entries(suites).sort(([a],[b])=>a.localeCompare(b)))
	{
		const ref=old.suites[slug],upload=hosted.hosted.upload;
		assert.equal(hosted.log,jobLog);
		assert.deepEqual([upload,hosted.hosted.bytes,hosted.hosted.digest],archives[slug]);
		const sites=phpWasmCorpusPositions(slug,hosted,install,{...job,upload});assert.deepEqual(sites,ref.positions);
		assert.deepEqual(positions,sites);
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

/**
 * Derive the repaired inventory from both records for each installation, not from the claimed total.
 *
 * @param prior - Original authenticated predecessor corpus.
 * @param bundle - Six paired archive and independently installed consumer records.
 */
export function repairedPhpWasmInventory(prior,bundle)
{
	assert.equal(bundle.scope,"paired-repaired-php-wasm-corpus");
	const [run,job]=repairedPhpWasmJob,{deliveries,positions}=repairedPhpWasmDeliveries(prior,bundle.suites,{run,job});
	assert.deepEqual(bundle.deliveries,deliveries);assert.deepEqual(bundle.positions,positions);
	return positions;
}
