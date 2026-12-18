/** @file A PHP caller supplies a checked input and receives a projected base value; neither observation is a callback. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sha256} from "../../src/capsule/node.mjs";
import {phpWasmSubtypeReview,phpWasmSubtypeRefinements} from "../../tests/helpers/php-wasm-subtype-fixture.mjs";
import {zendSubtypeDeclarations,zendSubtypeSettings,zendSubtypePins} from "./candidate-zend-subtype.mjs";
import {checkedZendPackageKeys} from "./candidate-zend-signature-cells.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";

const producer={run: 48353212357,job: 148479162847,verifier: "ba4c3772c6fed8b2a5f92095c31a7befdef16c20"};
const independent={run: 48356179360,job: 148489919433,artifact: 16310248873};
const digest="cb002de04f4d3196b81bae2e87049c7f4ebea99dd26300507e3a6b94d3b447b0";
/**
 * Validate the installed evidence for direct PHP-Wasm Subtype arguments and results.
 *
 * @param r - Recorded package and application evidence for direct PHP-Wasm Subtype arguments and results.
 */
export function zendSubtypeKeys(r)
{
	const review=phpWasmSubtypeReview(),contract=zendSubtypeDeclarations(review,phpWasmSubtypeRefinements);
	return checkedZendPackageKeys(r,{
		id: "subtype"
		, scope: "installed-php-wasm-direct-subtype"
		, producer
		, pins: zendSubtypePins
		, settings: zendSubtypeSettings["php-wasm"]
		, review
		, contract
		, clientKey: "generated:consumer.php"
		, boundKey: "verifier:bounds.php"
		, original: "73235776abaad9e84dffab385cb0bf6546c46d42d96c8aaa0f3feec56dde89ae"
		, boundary: sha256(readFileSync(new URL("../../tests/fixtures/candidate-zend-subtype/bounds.php",import.meta.url)))
		, positions: [["subtype","parameter"],["subtype","result"]]});
}
/**
 * Register verified positions for direct PHP-Wasm Subtype arguments and results.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendSubtypeCells(exact,ledger,read)
{
	if(!ledger.zendDirectSubtype)return 0;
	assert.deepEqual(ledger.zendDirectSubtype.verification,independent);
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {subtype: ["zendDirectSubtype",digest]},prefix: "zend-",keys: zendSubtypeKeys});
}
