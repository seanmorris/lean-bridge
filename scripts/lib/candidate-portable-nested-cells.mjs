/** @file Admit standalone nested checked records and their erased proof, separately from callback and Fin cases. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nestedCheckedRecordPythonCounts as python} from "../../tests/helpers/nested-checked-record-python-fixture.mjs";
import {nestedCheckedRecordRubyCounts as ruby} from "../../tests/helpers/nested-checked-record-ruby-fixture.mjs";
import {nestedCheckedRecordRustCounts as rust} from "../../tests/helpers/nested-checked-record-rust-fixture.mjs";
import {nestedCheckedRecordRustInputNames as inputNames} from "../../tests/helpers/nested-checked-record-rust-install.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {nestedPortableReviews,nestedPortableSources,nestedPortableTrees} from "./candidate-portable-nested.mjs";
import {portableNestedVerifier,qualifyNestedPortableHosts} from "./candidate-portable-nested-replay.mjs";
import {nestedValuesOutput} from "./candidate-portable-nested-clients.mjs";

const name="portable-nested-records",counts={python,ruby,rust},digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const edges=["checked-record/result","checked-record/parameter","checked-record/field","proof/field"];
const files={python: "-py3-none-manylinux_2_38_x86_64.whl",ruby: "-x86_64-linux.gem",rust: ".crate"};
/**
 * Only hosts that qualified on four independently built selections can contribute their four coordinates per route.
 *
 * @param exact - Previously admitted positions.
 * @param ledger - Candidate and authenticated individual uploads.
 * @param read - Reader for replayed compact receipts.
 */
export function addPortableNestedCells(exact,ledger,read)
{
	const pin=ledger.portableNested;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.scope,r.schemaVersion],[corpusCandidate,corpusCandidate,portableNestedVerifier,"installed-"+name,1]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt],[48180142761,147880592764,1]);assert.deepEqual(h.uploads,pin.uploads);assert.equal(r.log,pin.log);digest(r.log);
	const qualified=qualifyNestedPortableHosts(r.routes,h.conclusion);assert.deepEqual(r.qualified,qualified);
	assert.deepEqual(Object.keys(h.uploads).sort(),r.routes.map(b=>b.route+"-"+b.mode).sort());assert.equal(new Set(Object.values(h.uploads).map(a=>a.id)).size,4);
	const keys=[];for(const b of r.routes)
	{
		const {mode,route}=b,full=mode==="full",path=route==="ordinary"?"ordinary-source":"reviewed-ir",a=h.uploads[route+"-"+mode];
		assert.ok(Number.isSafeInteger(a.id) && a.id>0 && a.bytes>0 && a.bytes<=205*1024**2);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.deepEqual([b.sourceSet,b.review,b.tree],[nestedPortableSources,nestedPortableReviews[mode],nestedPortableTrees[route][mode]]);
		assert.deepEqual(b.contract,{record: "lean:NestedCheckedRecords.Packet",erased: "linked",payload: ["digit","word"],positions: full?[...edges.slice(0,3),"fin/field",edges[3]]:[edges[0]]});
		for(const k of ["comparison","receipt","binding","model","runtime"])digest(b[k]);
		for(const host of qualified)
		{
			const row=b.rows[host],f=b.archives.flat().find(x=>x.path==="archives/nestedcheckedrecords-1.0.0"+files[host]);assert.ok(f && f.bytes>0);
			assert.equal(row.archive,f.sha256);digest(row.inner);digest(row.inventory);assert.equal(row.runs.length,host==="python"?2:1);
			if(host==="python")
			{
				assert.deepEqual(row.runs.map(v=>[v.version,v.inner,v.resolvedOffline]),["3.11.18","3.12.16"].map(v=>[v,row.inner,true]));
				assert.deepEqual(row.runs[0].requires,row.runs[1].requires);assert.equal(row.runs[1].dependency,null);
			}
			for(const t of row.runs)
			{
				assert.equal(t.archive,row.archive);digest(t.source);digest(t.bounds);assert.deepEqual(t.observations.map(o=>o.relocated),[false,true]);
				for(const obs of t.observations)
				{assert.equal(obs.outputs.length,2);assert.deepEqual(JSON.parse(obs.outputs[0]),counts[host][mode]);assert.equal(obs.outputs[1],nestedValuesOutput);}
				assert.deepEqual(t.observations[0].outputs,t.observations[1].outputs);
				if(host==="rust")
				{assert.deepEqual(row.api,{present: full?inputNames:[],absent: full?[]:inputNames});assert.equal(t.sourceRemoved,true);assert.equal(t.registry,row.vendor.archive);digest(t.controls);digest(t.lock);}
			}
			if(full)
			{
				assert.equal(exact.get([host,"fin",path,"field"].join("/"))?.evidence,"language-fin");
				for(const edge of edges)
				{const [shape,pos]=edge.split("/");keys.push([host,shape,path,pos].join("/"));}
			}
		}
	}
	assert.equal(new Set(keys).size,8*qualified.length);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
