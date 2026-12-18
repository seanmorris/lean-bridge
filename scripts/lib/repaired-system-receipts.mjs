/** @file Bind restored managed and systems packages to the authentic first-attempt uploads. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compareCargoDeliveries,compareNugetDeliveries} from "./successor-system-corpus.mjs";

/**
 * Read only the independently restored NuGet receipt and verify all six comparisons.
 *
 * @param raw - Exact repaired package replay.
 * @param earlier - Earlier product receipt used in the comparison.
 */
export function verifiedRepairedNugetCases(raw,earlier)
{
	assert.equal(sha256(raw),"5b3c0ea6cd79a990a2ef99ec89c23b2dbcef5be129ca1dcec38c6fe011e32588");
	const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
	assert.deepEqual(r.hosted,{
		run: 48966660540
		, job: 150607863939
		, attempt: 1
		, id: 16613748106
		, bytes: 317757363
		, digest: "sha256:4c2c1f7c78d566a494c030df935af19dac62f6fff017f12489be5d2f3b1ab7cc"
		, log: "af06d09f1dc4abf58fafbb550e0a3d54a930920fa6cbaccd486d23f92fa6db2f"
	});
	assert.deepEqual(r.earlierDeliveries,compareNugetDeliveries(earlier,r));return r.positions;
}

/**
 * Verify the independently restored Cargo receipt against the original CI archive and caller log.
 *
 * @param raw - Canonical independent restore, byte-pinned by the release ledger.
 * @param earlier - Independently verified earlier product.
 */
export function verifiedRepairedCargoCases(raw,earlier)
{
	assert.equal(sha256(raw),"efbe6ad6f19db98026d54e9a5d0f0e8299712540bc0bc3b2b4a8d0400f0e145b");
	const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
	assert.deepEqual(r.hosted,{
		run: 48968399790
		, job: 150613361850
		, attempt: 1
		, id: 16615186361
		, bytes: 333017781
		, digest: "sha256:da91fe2d6f5b775f8e1809ad096b144e797c5c4f605d63f6b1a9d85c93c62dfb"
		, log: "47fa716a25f9ec83947ea93475444b5b2bc2fabdc35ba6590ae63ed075598977"
	});
	assert.deepEqual(r.earlierDeliveries,compareCargoDeliveries(earlier,r));return r.positions;
}
