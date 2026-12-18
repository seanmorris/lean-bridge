/** @file Admit only the two direct-Subtype parameters from complete independent original/repaired compiler and installed receipts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlDirectSubtypeCases} from "./perl-direct-subtype-evidence.mjs";
/**
 * Require the exact actual receipts before replaying their full metadata and stock installation chains.
 *
 * @param control - Canonical independently collected original acceptance bytes.
 * @param raw - Canonical independently collected repaired acceptance bytes.
 * @param occupied - Previously credited matrix positions.
 */
export function installedPerlDirectSubtypeCases(control,raw,occupied)
{
	assert.equal(sha256(control),"6087d68b3ab707315aa598dd254efdcf57ddf9c393c8bc3d7e4ba7b22496e8fe");assert.equal(sha256(raw),"8b5e83ea6e29beb11bf250d0734a60adc51cc3ce044b9644e11761fb6bd53130");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return perlDirectSubtypeCases(c,r,occupied);
}
