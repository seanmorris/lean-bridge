/** @file Build inputs are fixed by real earlier four-ABI installs; staging alone cannot qualify an archive. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {repairedCpanInputs} from "../scripts/lib/repaired-cpan-inputs.mjs";
import {perlCorpusReceipts,perlCorpusObservations} from "../scripts/lib/successor-perl-observations.mjs";
test("the three CPAN suites reconstruct the original test, actual caller and complete author pair",()=>{
	const expected=["04f4f4172005d9037176b62978348664a3488625ad0228a2e2f0946a40a25fac","51302e43910f44247cdf06d53fb21b13fff921798929a7baa3f7fbbd9ff77a7e","59c866c381b9fa1c0eaba103836bbc2685daa558334109f9e7232569c8525a5e"],ids=new Set();
	for(const [i,[suite,[pin]]] of Object.entries(perlCorpusReceipts).entries())
	{
		const raw=readFileSync(new URL("../docs/evidence/successor-c601940/"+suite+"-hosted.json",import.meta.url));assert.equal(sha256(raw),pin);
		const r=JSON.parse(raw),trees=r.rows.map(x=>x.sourceTree);assert.equal(repairedCpanInputs(suite,r.test,r.caller,trees),expected[i]);
		for(const p of perlCorpusObservations(suite,r))ids.add(p);
		assert.throws(()=>repairedCpanInputs(suite,r.test,r.caller,trees.toReversed()));
		assert.throws(()=>repairedCpanInputs(suite,r.caller,r.test,trees));
	}
	assert.equal(ids.size,256);
});
