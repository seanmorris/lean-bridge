/** @file Bind the repaired fixture helpers to the original public Fin and Subtype contracts and callers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const pins={
	subtype: ["29a219e0fdc00b865c59bcb46d8f44f4b50f0ebc48729dc1e623bbf1d5c53d4c","f77e64ea1cd6f4c816489aa2159dee3dc62e09c7c4a94b4eb37d0648b2441440","c59a0873f716e905470307b55498b41326584a1693d680b044cdbd11736a19b9","82e8056c98af1f3a017fe465171375dd1113f5f82c44f65266cb69de33a2917a"]
	, fin: ["9328c2fde9618bd654b9cf14d6af7822a6694057bd3e2c0f41f890e5cf16c162","7551e3f17211bbe461e1e1bed6c0cc255ac81e6addf4e4972711edbf4133ba70","601007a8abf747e15b93cb4a911543d09404f0cf62d2212174705ca90fde86e7","0a5ec9a010b4f932836861bd97185632c9f06033c799bc86ec28108b79e6b39c"]
};
/**
 * The install helper changed for C/WIT wire-up; neither the Lean authors nor the
 * unchanged C#, Java, Kotlin and native PHP programs may drift with it.
 *
 * @param kind - Fin or Subtype suite.
 * @param source - Independently reconstructed inputs, authors, programs and parsed Lean contract.
 */
export function repairedManagedRefinementInputs(kind,source)
{
	assert.ok(Object.hasOwn(pins,kind));const hashes=["inputs","authors","callers","contract"].map(k=>sha256(canonicalJson(source[k])));
	assert.deepEqual(hashes,pins[kind]);return hashes[0];
}
