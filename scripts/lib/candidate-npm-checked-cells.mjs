/** @file Scope the five npm profiles to the checked positions demonstrated by installed calls. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { npmContractProfiles } from "./candidate-npm-contracts.mjs";
import { npmCheckedRun,npmCheckedJob,npmCheckedVerifier } from "./candidate-npm-contract-origin.mjs";
import { checkedCallbackCases } from "./candidate-npm-checked-positions.mjs";

/**
 * No build, browser, or repeated invocation increases the number of distinct cells.
 *
 * @param exact - Current accepted evidence map.
 * @param ledger - Candidate and original upload pins.
 * @param read - Canonical receipt bytes.
 */
export function addNpmCheckedCells(exact,ledger,read)
{
	const added=new Map(),uploads=new Set(),hash=h=>assert.match(h,/^[a-f0-9]{64}$/u);
	for(const [suite,p] of Object.entries(ledger.npmCheckedCallbacks??{}))
	{
		assert.ok(Object.hasOwn(checkedCallbackCases,suite));const s=checkedCallbackCases[suite],name="npm-"+suite;
		const b=read(name),r=JSON.parse(b),h=r.hosted;
		assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);
		assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.verifier,r.suite,r.scope],[corpusCandidate,corpusCandidate,1,npmCheckedVerifier,suite,"installed-"+name]);
		assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[npmCheckedRun,npmCheckedJob,1,p.upload,p.digest]);
		assert.ok(["success","failure"].includes(h.conclusion) && Number.isSafeInteger(p.voComment) && p.voComment>0);
		assert.ok(Number.isSafeInteger(h.bytes) && h.bytes>0 && h.bytes<=100*1024**2);assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && !uploads.has(h.upload));uploads.add(h.upload);
		hash(r.log);hash(r.comparison);assert.equal(sha256(canonicalJson(r.inputs)),s.inputs);
		assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);for(const o of Object.values(r.originals))
		{hash(o.tap);hash(o.checks.verified);hash(o.checks.report);}
		assert.deepEqual(r.rows.map(v=>v.route),["ordinary","reviewed"]);const [a,z]=r.rows;
		assert.equal(a.runtime,z.runtime);assert.equal(a.contract.core,z.contract.core);assert.notEqual(a.component,z.component);assert.notEqual(a.receipt,z.receipt);
		for(const row of r.rows)
		{
			const t=row.typed,c=row.contract;assert.deepEqual([c.shape,c.constructor,c.positions],[s.shape,s.module+"."+s.constructorName,["callback-parameter","callback-result"]]);
			for(const v of [row.component,row.runtime,row.ir,row.binding,row.receipt,c.sourceTree,c.wasm,c.core,t.emittedSha256,t.compilerSha256,t.declarationsSha256]) hash(v);
			assert.deepEqual([t.component,t.runtime,t.sourceSha256,t.receiptSha256],[row.component,row.runtime,s.source,row.receipt]);assert.match(t.tsc,/^Version \d+\.\d+\.\d+$/u);
			assert.deepEqual(t.result,{argument: s.argument,reply: s.reply,recovered: s.recovered,badArgument: true,badReply: true});
			for(const profile of npmContractProfiles) for(const pos of c.positions)
			{
				const key=[profile,s.shape,row.route==="ordinary" ? "ordinary-source" : "reviewed-ir",pos].join("/");
				assert.ok(!exact.has(key) && !added.has(key),key);added.set(key,{evidence: name,voComment: p.voComment});
			}
		}
	}
	for(const [k,v] of added) exact.set(k,v);return added.size;
}
