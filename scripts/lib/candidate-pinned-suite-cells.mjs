/** @file A suite cannot contribute a partial set of cells, even if collision is discovered in a later suite. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

/**
 * Stage every verified position before mutating the caller's coverage map.
 *
 * @param exact - Previously qualified positions and their supporting receipts.
 * @param ledger - Pinned candidate and verifier records.
 * @param read - Read a receipt by name.
 * @param policy - Registration rules for this set of suites.
 * @param policy.accepted - Ledger keys and expected receipt digests by suite.
 * @param policy.prefix - Prefix for the receipt names.
 * @param policy.keys - Validate a receipt and derive its installed positions.
 */
export function addPinnedSuiteCells(exact,ledger,read,{accepted,prefix,keys})
{
	const additions=new Map();
	for(const [id,[key,pinned]] of Object.entries(accepted))
	{
		const p=ledger[key];if(!p)continue;assert.equal(ledger.candidate,corpusCandidate);
		const name=prefix+id,bytes=read(name),r=JSON.parse(bytes);
		assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),pinned);assert.equal(p.sha256,pinned);
		assert.deepEqual([p.comparison,p.hosted,p.log],[r.comparison,r.hosted,r.log]);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);
		for(const k of keys(r,id))
		{assert.ok(!exact.has(k)&&!additions.has(k),k);additions.set(k,{evidence: name,voComment: p.voComment});}
	}
	for(const [k,v] of additions)exact.set(k,v);return additions.size;
}
