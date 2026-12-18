/** @file Refuse a substituted Lean author project, public client or collection test before a hosted build. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const hashes={dotnet: "fb46b8485c267ae2e58b825a4efe299181357099978122ab42f50a28b391debd",rust: "56a2c879b11beae6ac54fc2c796ac31dc2002ae60c83a3d5d689c9b725b74cbd",python: "bd9b397e90b5aec972c5212d5cc25868443ebe76176fdc43dabff89086c6163b",ruby: "232a497cc9e5144730163bd102474b5f4bd480e6b217a319f5254e32cdb518fb"};
/**
 * Check both independently authored source trees and the caller bound to this host.
 *
 * @param host - Exact NuGet, Cargo, PyPI or RubyGems consumer.
 * @param facts - Original test and public caller digests plus both reconstructed source trees.
 */
export function checkCollectionInputs(host,facts)
{
	assert.ok(Object.hasOwn(hashes,host));const hash=sha256(canonicalJson(facts));assert.equal(hash,hashes[host],host+" field inputs");return hash;
}
