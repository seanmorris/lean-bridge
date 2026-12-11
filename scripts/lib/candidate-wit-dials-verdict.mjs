/** @file Keep WIT cursor behavior, build reproducibility and post-link deployment separate. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableSearch} from "./candidate-systems-install-handoff.mjs";

export const dialsCaller="1cf81a14b3d23f490859c0674d602f7dbb7ff29fb096765728bb533406f602f0";
const results={abandoned: ["direct-wit:abandoned-at-exit",true],external: ["direct-wit:6 opens;8 pulls;6 closes",true],private: ["direct-wit:6 opens;8 pulls;6 closes",true],trap: ["direct-wit:trapped;output-unchanged;peer-retired",false]};
const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const routes=["ordinary","reviewed"];
/**
 * Require every behavior, finalizer and resolved package library, not just a successful exit.
 *
 * @param s - Observations from one location of one installed application.
 */
function successful(s)
{
	assert.deepEqual(Object.keys(s.outcomes).sort(),Object.keys(results));
	for(const [k,[observation,finalizer]] of Object.entries(results))assert.deepEqual(s.outcomes[k],{exit: 0,observation,finalizer});
	for(const n of ["lib/libdials_wasmtime.so","lib/libwasmtime.so","lib/libleanshared.so"])hash(s.selected[n]);
	for(const h of Object.values(s.selected))hash(h);
}
/**
 * An absent, different, relinked-only or nonportable installation never counts as a moved application.
 *
 * @param author - Producer identities for two independent builds.
 * @param runs - Observations from four freshly installed archives.
 * @param occupied - Require exact, unmodified deployment with an SDK at the former location.
 */
export function dialsDeploymentVerdict(author,runs,occupied=false)
{
	assert.match(author.candidate,/^[0-9a-f]{40}$/u);hash(author.review);hash(author.reviewSource);
	for(const record of [author.rows,runs])assert.deepEqual(Object.keys(record).sort(),["first","second"]);
	assert.notEqual(author.rows.first.ordinary.tree,author.rows.first.reviewed.tree);assert.notEqual(author.rows.first.ordinary.archive,author.rows.first.reviewed.archive);
	assert.deepEqual(author.rows.first,author.rows.second);assert.deepEqual(runs.first,runs.second);
	for(const v of [author.rows.first,runs.first])assert.deepEqual(Object.keys(v).sort(),routes);
	const blocked=[];
	for(const route of routes)
	{
		const r=runs.first[route],ref=author.rows.first[route],i=r.installed;
		for(const k of ["receipt","archive","binding","tree"])hash(ref[k]);
		assert.deepEqual([r.caller,r.sameInstalledBinary,i.name,i.profile,i.route,i.receiptSha256,i.archiveSha256,i.bindingIrSha256,i.reviewedSourceSha256],
			[dialsCaller,true,"dials","native-wit-io-v1",route,ref.receipt,ref.archive,ref.binding,route==="reviewed"?author.review:null]);
		for(const key of ["manifest","component","trap"])hash(r[key]);
		successful(r.initial);successful(r.relinked);assert.deepEqual(r.relinked.selected,r.initial.selected);
		if(occupied)
		{
			assert.equal(r.experiment,undefined);assert.deepEqual(r.occupied,r.relocated);successful(r.occupied);
		}
		if(r.experiment)
		{
			const x=r.experiment;assert.deepEqual([x.scope,x.sameInstalledBinary],["private-metadata-experiment",true]);
			assert.deepEqual(Object.keys(x.edits).sort(),["lib/lean-bridge-bin-layout.rsp","lib/pkgconfig/dials-wit.pc"]);
			for(const f of Object.values(x.edits))
			{hash(f.sha256);assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>0);}
			successful(x.moved);assert.deepEqual(x.moved.selected,r.initial.selected);
			assert.deepEqual(x.moved.search,[{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]);
		}
		assert.deepEqual(r.initial.search,r.relocated.search);assert.ok(Array.isArray(r.initial.search));
		if(r.relocated.outcomes.private.exit===127)
		{
			assert.deepEqual(Object.keys(r.relocated.outcomes).sort(),Object.keys(results));const missing=r.relocated.outcomes.private.missing;
			assert.ok(Object.hasOwn(r.initial.selected,"lib/"+missing));for(const o of Object.values(r.relocated.outcomes))assert.deepEqual(o,{exit: 127,missing});
			assert.deepEqual(r.relocated.selected,{});blocked.push({route,reason: "loader",missing});
		}
		else
		{
			successful(r.relocated);assert.deepEqual(r.relocated.selected,r.initial.selected);
			if(!portableSearch(r.relocated.search))blocked.push({route,reason: "nonportable-search"});
		}
	}
	return {status: blocked.length?"blocked":"passed",blocked};
}

/**
 * Retain this frozen control as a named failure, without counting the two
 * iterator rows twice or crediting the derivative packages.
 *
 * @param bytes - Exact compact observation checked into the candidate ledger.
 */
export function frozenDialsFinding(bytes)
{
	const pin="af509132cf84097873e0bf74e7bce3aa2efe9e1ca6b9ab8fb642bb375c1214e7";
	assert.equal(sha256(bytes),pin);const r=JSON.parse(bytes);
	assert.deepEqual([r.schemaVersion,r.scope,r.author.candidate,r.producer],[1,"local-wit-synchronous-iterator-deployment",corpusCandidate,sha256(canonicalJson(r.author))]);
	const v=dialsDeploymentVerdict(r.author,r.runs);assert.deepEqual(v,{status: r.status,blocked: r.blocked});
	assert.deepEqual(v.blocked,routes.map(route=>({route,reason: "loader",missing: "libdials_wasmtime.so"})));
	return {receipt: "wit-dials-deployment",sha256: pin,contributesInstalledRows: 0,...v};
}
