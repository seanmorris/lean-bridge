/** @file Only independently reinstalled scripting packages from these original CI uploads earn credit. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compareScriptedDeliveries} from "./successor-scripted-corpus.mjs";

const pins={ruby: {
	receipt: "342b0a86d10b79406e9c5dd7eb3338b19e3a04f1e862dc01538239e65f9223b8"
	, hosted: {
		run: 48970260033,job: 150619229213,attempt: 1,id: 16615785857,bytes: 309722569
		, digest: "sha256:9551f07fec257f7cf79418b38a31a0b04008281716299855c8a8baaa3fabfdc7"
		, log: "ac11f468913e0904034beb41ca7d5d2ef5eb9f96bd9ddc9a6dae03740402a406"
	}
}
, python: {
	receipt: "f6e14670eba46a03c77099130110b105ebba7b9cafaa740c15ccd033f4f4871e"
	, hosted: {
		run: 48971693713,job: 150623752374,attempt: 1,id: 16616367353,bytes: 317447364
		, digest: "sha256:8ca250c6feca7f8c5f67c4967c0f6e96655a9aa6e1531e69c18c482b5fc7afff"
		, log: "5c90affcc392ac7e355aae96d724ab382aedfe7027a8802c3f53a6bedda71580"
	}
}};
/**
 * Recompute the observed positions and the comparisons to both author routes on the earlier product.
 *
 * @param profile - Target scripting language.
 * @param raw - Exact repaired release receipt.
 * @param earlier - Authenticated earlier release receipt.
 */
export function verifiedRepairedScriptedCases(profile,raw,earlier)
{
	assert.ok(Object.hasOwn(pins,profile));const pin=pins[profile];assert.equal(sha256(raw),pin.receipt);
	const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(r.hosted,pin.hosted);
	assert.deepEqual(r.earlierDeliveries,compareScriptedDeliveries(profile,earlier,r));return r.positions;
}
