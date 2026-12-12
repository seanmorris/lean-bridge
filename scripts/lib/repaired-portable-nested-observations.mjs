/** @file Distinguish nested public values on the repaired release from historical archive identities. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nestedPortableTrees,nestedPortableReviews,nestedPortableSources} from "./candidate-portable-nested.mjs";
import {qualifyNestedPortableHosts,repairedNestedJob,repairedNestedVerifier} from "./candidate-portable-nested-replay.mjs";
import {nestedValuesOutput} from "./candidate-portable-nested-clients.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {nestedCheckedRecordRustApiProbe,nestedCheckedRecordRustInputNames} from "../../tests/helpers/nested-checked-record-rust-install.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const historicalNestedReceipt="7e972bdf8f01a2664ebed1c0aa00381cc136dbce7039437aad0775061fde38b6";
const hosts=["python","ruby","rust"],edges=["checked-record/result","checked-record/parameter","checked-record/field","fin/field","proof/field"];
/**
 * Require all four releases and independent, source-free package-manager calls. The restricted
 * API tests the absence of inputs; its success must never add more full-API positions.
 *
 * @param previous - Exact previously qualified four-release corpus.
 * @param current - The repaired producer and its independent installs.
 */
export function compareRepairedNestedDeliveries(previous,current)
{
	assert.equal(sha256(previous),historicalNestedReceipt);const old=JSON.parse(previous),ids=new Set(),deliveries=[];
	assert.deepEqual([current.schemaVersion,current.candidate,current.verifier,current.scope,current.hosted.attempt,current.hosted.conclusion],[1,workshopPackageProduct,repairedNestedVerifier,"reinstalled-named-repaired-portable-nested",1,"success"]);
	assert.deepEqual([current.hosted.run,current.hosted.job],repairedNestedJob);
	const uploads=current.hosted.uploads;assert.deepEqual(Object.keys(uploads).sort(),old.routes.map(r=>r.route+"-"+r.mode).sort());
	assert.equal(new Set(Object.values(uploads).map(a=>a.id)).size,4);
	const oldUploads=new Set(Object.values(old.hosted.uploads).map(a=>a.id));
	for(const a of Object.values(uploads))
	{assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&!oldUploads.has(a.id)&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=205*1024**2);assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);}
	assert.deepEqual(current.qualified,hosts);assert.deepEqual(qualifyNestedPortableHosts(current.routes,"success"),hosts);
	for(const [i,b] of current.routes.entries())
	{
		const {mode,route}=b,a=old.routes[i],path=route==="ordinary"?"ordinary-source":"reviewed-ir",full=mode==="full";
		assert.deepEqual([a.mode,a.route],[mode,route]);assert.deepEqual([b.tree,b.review,b.sourceSet],[nestedPortableTrees[route][mode],nestedPortableReviews[mode],nestedPortableSources]);
		assert.deepEqual(b.contract,a.contract);assert.deepEqual(b.contract.positions,full?edges:["checked-record/result"]);assert.deepEqual(Object.keys(b.local).sort(),hosts);
		for(const host of hosts)
		{
			const facts=b.rows[host],reference=a.rows[host],traces=b.local[host];assert.equal(traces.length,host==="python"?2:1);
			for(const [j,trace] of traces.entries())
			{
				const original=facts.runs[j],peer=reference.runs[j];comparePortableInstalls(host,host==="rust"?original.named:original,trace);
				assert.deepEqual([trace.archive,trace.source,trace.bounds],[facts.archive,peer.source,peer.bounds]);
				assert.deepEqual(trace.observations,peer.observations);assert.deepEqual(trace.observations.map(x=>[x.relocated,x.outputs[1]]),[[false,nestedValuesOutput],[true,nestedValuesOutput]]);
				assert.deepEqual(trace.resolution.requested,["nestedcheckedrecords"+(host==="python"?"==":"=")+"1.0.0"]);
				if(host==="rust")
				{
					const api=full?{present: [...nestedCheckedRecordRustInputNames],absent: []}:{absent: [...nestedCheckedRecordRustInputNames],present: []};
					assert.deepEqual(facts.api,api);assert.deepEqual(trace.probes,{api,source: sha256(nestedCheckedRecordRustApiProbe),code: full?0:101,diagnostic: full?null:"E0432"});
				}
			}
			for(const edge of b.contract.positions)
			{const [shape,site]=edge.split("/");ids.add([host,shape,path,site].join("/"));}
			const project=(r,f)=>({archive: f.archive,inner: f.inner,inventory: f.inventory,model: r.model,binding: r.binding,tree: r.tree,runtime: r.runtime});
			const x=project(a,reference),y=project(b,facts);deliveries.push({route,mode,host,reference: x.archive,repaired: y.archive,changed: Object.keys(x).filter(k=>canonicalJson(x[k])!==canonicalJson(y[k])).sort()});
		}
	}
	assert.equal(ids.size,30);return {referenceProduct: old.candidate,deliveries,positions: [...ids].sort()};
}
