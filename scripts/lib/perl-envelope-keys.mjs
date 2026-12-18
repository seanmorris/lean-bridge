/** @file Admit only the two recursive Envelope fields from complete independent original/repaired compiler and installed receipts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlEnvelopeCases} from "./perl-envelope-evidence.mjs";
/**
 * Require the exact actual receipts before replaying their full metadata and stock installation chains.
 *
 * @param control - Canonical independently collected original acceptance bytes.
 * @param raw - Canonical independently collected repaired acceptance bytes.
 * @param occupied - Previously credited matrix positions.
 */
export function installedPerlEnvelopeCases(control,raw,occupied)
{
	assert.equal(sha256(control),"e59743298d905772cc1ae3df9601f985bb169ca040f52ed70913ac058ff72b83");assert.equal(sha256(raw),"38ac18602e0b21ac2eb36a51815852a010546f60bf0ccf8a720dbc403c9a3db3");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return perlEnvelopeCases(c,r,occupied);
}
