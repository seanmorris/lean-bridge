/** @file Bind the two independently installed callback releases to their first-attempt uploads and the shared npm runtime. */
import assert from "node:assert/strict";
import {namedCallbackPositions} from "./successor-npm-checked-positions.mjs";

export const checkedReceiptPins={
	"callback-checked-record": ["8488bca2b757eae17aa64b5ee8949e78ab44df898f09db746f7ac4eae46f8444",16608824435,6857446,"858f8dcf5cf57fd1fb426fe64cf363928b1436b5195786a6fe821a2cffb28e5a"]
	, "callback-subtype": ["3ef94ab14315cba61710c132ee2c76558d51e61eb578148580ca553fbf2a0877",16609695265,6837374,"d5fa45d03c8eee6f97e5f8a70008d540a804489afc7309ca5292fa7eed4001fe"]
};
/**
 * Check by-name installations against the authenticated producer and the independently installed npm corpus.
 *
 * @param suite - Exact callback package suite.
 * @param r - Pinned compact receipt.
 * @param corpus - Independently authenticated npm corpus for the same product.
 */
export function inventoryCheckedPositions(suite,r,corpus)
{
	const [,upload,bytes,zip]=checkedReceiptPins[suite],h=r.hosted;
	assert.deepEqual([r.suite,r.candidate,h.run,h.job,h.conclusion,h.upload,h.bytes,h.digest],[suite,corpus.product,48953127641,150564799181,"success",upload,bytes,"sha256:"+zip]);
	assert.equal(r.log,"304de7e7a101ffcd95444f39318d09959d1dfa733b1971779b196125292f0e07");
	const anchors=corpus.documents["npm-direct-corpus"].results.records.map(a=>[a.path,a.runtime]);
	assert.deepEqual(r.named.routes.map(a=>[a.route==="ordinary"?"ordinary-source":"reviewed-ir",a.facts.runtime]),anchors);
	const ids=namedCallbackPositions(r);assert.equal(ids.length,suite==="callback-checked-record"?40:20);return ids;
}
