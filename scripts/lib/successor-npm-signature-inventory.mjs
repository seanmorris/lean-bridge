/** @file Reconcile the five public npm package contracts with their original, independent CI steps. */
import assert from "node:assert/strict";
import {signatureClaims} from "./successor-npm-signature-claims.mjs";
import {npmSignatureSuites} from "./successor-npm-signature-origin.mjs";

const uploads={"host-null": 16601053266,"optional-parameter": 16601851040,"direct-dependent": 16601627865,"fin-callbacks": 16601518604,specializations: 16601659293};

/**
 * Preserve each suite's host and positions; an original from a green sibling is not interchangeable.
 *
 * @param suites - Five receipts from independent installations of the uploaded archives.
 */
export function npmSignatureInventory(suites)
{
	assert.deepEqual(Object.keys(suites).sort(),[...npmSignatureSuites].sort());
	const all=new Set(),logs=new Set(),digests=new Set();
	for(const suite of npmSignatureSuites)
	{
		const r=suites[suite],h=r.hosted;assert.equal(r.suite,suite);
		assert.deepEqual([h.run,h.job,h.attempt,h.conclusion,h.suiteConclusion,h.upload],[48936617362,150511351631,1,"success","success",uploads[suite]]);
		assert.deepEqual(r.positions,signatureClaims(r));logs.add(r.log);digests.add(h.digest);
		for(const id of r.positions)
		{assert.ok(!all.has(id),id);all.add(id);}
	}
	assert.equal(logs.size,1);assert.equal(digests.size,npmSignatureSuites.length);return [...all].sort();
}
