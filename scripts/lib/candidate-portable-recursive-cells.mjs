/** @file Admit only installed recursive-tree positions, not alias refusals or an untested record field. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract,recursivePortableReview,recursivePortableSources,recursivePortableTrees} from "./candidate-portable-recursive.mjs";
import {checkRecursiveTrace,portableRecursiveVerifier,qualifyPortableRecursive} from "./candidate-portable-recursive-replay.mjs";

const name="portable-recursive",digest=v=>assert.match(v,/^[a-f0-9]{64}$/u),files={python: "structured_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl",ruby: "structured-api-1.0.0-x86_64-linux.gem",rust: "structured-api-1.0.0.crate"};
/**
 * Require a qualifying package and actual before/after execution on both disjoint author routes.
 *
 * @param exact - Candidate matrix rows already accepted.
 * @param ledger - Pinned compact receipt and uploads.
 * @param read - Local evidence reader.
 */
export function addPortableRecursiveCells(exact,ledger,read)
{
	const pin=ledger.portableRecursive;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);assert.deepEqual([r.schemaVersion,r.scope,r.verifier,r.candidate,ledger.candidate],[1,"installed-"+name,portableRecursiveVerifier,corpusCandidate,corpusCandidate]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt],[48183459269,147892225748,1]);assert.equal(r.log,pin.log);digest(r.log);assert.deepEqual(h.uploads,pin.uploads);
	const keys=portableRecursivePositions(r);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}

/**
 * Project only public recursive-tree value crossings from an authenticated original job.
 *
 * @param r - Replayed original builds, installed package inventories and relocated caller results.
 */
export function portableRecursivePositions(r)
{
	const h=r.hosted;
	assert.deepEqual(Object.keys(h.uploads),["ordinary","reviewed"]);assert.notEqual(h.uploads.ordinary.id,h.uploads.reviewed.id);
	const qualified=qualifyPortableRecursive(r.routes,h.conclusion),contract=portableRecursiveContract(nativeRecursiveCallableReviewedIr());assert.deepEqual(qualified,r.qualified);
	const keys=[];for(const b of r.routes)
	{
		const route=b.route,path=route==="ordinary"?"ordinary-source":"reviewed-ir",a=h.uploads[route];assert.ok(Number.isSafeInteger(a.id) && a.id>0 && a.bytes>0 && a.bytes<=205*1024**2);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.deepEqual([b.sourceSet,b.review,b.tree,b.contract],[recursivePortableSources,recursivePortableReview,recursivePortableTrees[route],contract]);for(const k of ["comparison","receipt","model","binding","runtime"])digest(b[k]);
		assert.deepEqual(b.tools.python,["Python 3.11.18","Python 3.12.16"]);assert.match(b.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(b.tools.rustc,/^rustc 1\.90\.0 /u);assert.match(b.tools.cargo,/^cargo 1\.90\.0 /u);
		for(const host of qualified)
		{
			const row=b.rows[host],f=b.archives.flat().find(x=>x.path==="archives/"+files[host]);assert.ok(f && f.bytes>0);assert.equal(row.archive,f.sha256);
			for(const k of ["inner","inventory","bounds","source","observation"])digest(row[k]);assert.equal(row.runs.length,host==="python"?2:1);
			if(host==="python")assert.deepEqual(row.runs.map(t=>[t.version,t.inner,t.resolvedOffline]),["3.11.18","3.12.16"].map(v=>[v,row.inner,true]));
			assert.equal(sha256(canonicalJson(host==="python"?row.runs:row.runs[0])),row.observation);
			const peer=r.routes.find(s=>s.route!==route).rows[host];for(const k of ["bounds","source","support"])assert.deepEqual(row[k],peer[k]);assert.notEqual(row.archive,peer.archive);
			for(const t of row.runs)checkRecursiveTrace(host,t,row);
			for(const pos of contract.recursive)keys.push([host,"recursive",path,pos].join("/"));
		}
	}
	assert.equal(new Set(keys).size,8*qualified.length);return keys.sort();
}
