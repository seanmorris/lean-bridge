/** @file Join supplemental alias refusals to the previously accepted original package installations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkAliasTrace} from "./candidate-portable-alias-controls.mjs";
import {recursivePortableHosts} from "./candidate-portable-recursive.mjs";

const verifier="98802a5c8087bc0d26b1c2185d3da83e30d9db4b",name="portable-alias",hosts=Object.keys(recursivePortableHosts);
/**
 * Admit only nested alias callback arguments/results on the two original independently produced routes.
 *
 * @param exact - Already admitted matrix positions.
 * @param ledger - Pins for both original and supplemental evidence.
 * @param read - Read a named local evidence file.
 */
export function addPortableAliasCells(exact,ledger,read)
{
	const pin=ledger.portableAlias;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw),base=read("portable-recursive"),p=JSON.parse(base);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.equal(sha256(base),ledger.portableRecursive.sha256);
	assert.deepEqual([r.schemaVersion,r.scope,r.verifier,r.candidate,ledger.candidate,p.candidate,r.parent],[1,"installed-portable-nested-alias",verifier,corpusCandidate,corpusCandidate,corpusCandidate,sha256(base)]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion,r.qualified],[48185556619,147899528085,1,"success",hosts]);assert.equal(r.log,pin.log);
	assert.match(r.log,/^[0-9a-f]{64}$/u);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);assert.deepEqual(r.hosted.uploads,pin.uploads);
	assert.deepEqual(r.routes.map(b=>b.route),["ordinary","reviewed"]);assert.deepEqual(Object.keys(pin.uploads),["ordinary","reviewed"]);
	assert.equal(new Set([...Object.values(pin.uploads),...Object.values(p.hosted.uploads)].map(a=>a.id)).size,4);
	const controls=Object.fromEntries(Object.entries(recursivePortableHosts).map(([host,[ext]])=>[host,sha256(readFileSync(new URL("../fixtures/candidate-portable-alias/controls."+ext,import.meta.url)))]));
	assert.deepEqual(r.controls,controls);const keys=[];
	for(const b of r.routes)
	{
		const {route,runs,unavailable,originalUpload,archiveSet}=b,from=p.routes.find(x=>x.route===route),upload=pin.uploads[route];
		assert.deepEqual([unavailable,Object.keys(runs),originalUpload,archiveSet],[[],hosts,p.hosted.uploads[route],from.receipt]);
		assert.ok(Number.isSafeInteger(upload.id) && upload.id>0 && upload.bytes>0 && upload.bytes<=2*1024**2);assert.match(upload.digest,/^sha256:[0-9a-f]{64}$/u);
		const comparison={schemaVersion: 1,candidate: corpusCandidate,verifier,route,parent: r.parent,originalUpload,archiveSet,contract: from.contract,tools: from.tools,runs,unavailable};
		assert.equal(sha256(canonicalJson(comparison)),b.comparison);
		for(const host of hosts)
		{
			const row=from.rows[host],traces=host==="python"?runs[host]:[runs[host]];assert.equal(traces.length,row.runs.length);
			for(const [i,t] of traces.entries())
			{
				checkAliasTrace(host,t,row,controls[host]);const ref=row.runs[i];
				const identity=host==="python"?["version","interpreter","inner","requires","dependency","resolvedOffline"]:host==="ruby"?["interpreter"]:["lock","registry"];
				for(const k of identity)assert.deepEqual(t[k],ref[k]);
			}
			for(const pos of ["callback-parameter","callback-result"])keys.push([host,"alias",route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
		}
	}
	assert.equal(new Set(keys).size,12);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
