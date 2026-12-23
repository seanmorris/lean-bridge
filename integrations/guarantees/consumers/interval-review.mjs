/** @file Select the reviewed interval claims independently of the build under test. */
import { readFile } from "node:fs/promises";
import { canonicalJson } from "../../../src/capsule/node.mjs";

// Only host-native builds record Intervals.lean. Isolated builds use the
// Lake snapshot path root/Intervals.lean, even when the output is native.
const hostPins = {
	"Intervals.ordered": "583c307f1cf0fabccecac041d070beebfac72238188dd2712a590978ba99066c"
	, "Intervals.accepts": "edc41ef1252492997e625d41d785dec232001a80436a2c857b777b56d9ecbbec"
	, "Intervals.keeps": "c3274e5a44fcfa76240a12ba78e147b771af85929099acd6b33fe5acb0073dfa"
	, "Intervals.distance": "3a67d1120c76dc738aabf96623ff9c10c2271aa35ed940fe7bc978c1bc948dd6"
};

/**
 * Return the reviewed IR with the pins for the source layout used by the backend.
 *
 * @param native - Whether this is a native fixture.
 * @param backend - The requested Lean Bridge build backend.
 */
export async function intervalReview(native, backend)
{
	const bytes = await readFile(new URL("intervals.binding-ir.json", import.meta.url), "utf8");
	if(!native || backend !== "host") return bytes;
	const review = JSON.parse(bytes);
	for(const claim of review.declarations[0].source.extensions["lean-lang.org/claim-selection"])
	{
		if(!Object.hasOwn(hostPins, claim.theorem)) throw new Error("Missing host pin for " + claim.theorem);
		claim.evidenceSha256 = hostPins[claim.theorem];
	}
	return canonicalJson(review);
}
