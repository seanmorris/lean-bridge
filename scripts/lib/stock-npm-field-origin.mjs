/** @file Immutable original hosted results for each field or callback suite on both releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const pins={
	"aliases": ["1d5a2f7feeb7063104d405402fb952186e1412ef2e661acc46af1c3e374d5b87","46dfa53b74747b24cb22f293b3a66491fa206dfb94ab685890d056f7f2cf4bb9"]
	, "compounds": ["f6a293e0a00b3b94380e58fa5f5229d6bae8b26828ad946172fd9368d4c73826","f4b5b076850b735c6b1b9b8bce20b800ca9c6effd9a1766d4055e5bbe2f257ba"]
	, "lists": ["9c1afbb54126cd8df390167bf63c91dfa37e67385c423477d5a530ff5056a539","9b148647f495031cf19b9df4f0846e596f39bfa1328687eb31e6a128ce640050"]
	, "recursive": ["eb53a3a139a35ae45da593a4cbd0fe197f2af603395bfcd8a3c5c3e6a49d9e3c","6721900d90d472879be4e62c73b70b1541f2a946a1c5433beb0855319e2ebb62"]
	, "variants": ["46ea44dc83a208a92fe5d2901830bee48ce87e4b598de7f9732446d002be0130","c828e86d787ca4c5b3c96337a353e2b68cfcc3c26d4860e2c029ccf696ad7f35"]
	, "callback-checked-record": ["8488bca2b757eae17aa64b5ee8949e78ab44df898f09db746f7ac4eae46f8444","f9ef2eebd0a03e9b8773ec3fea45d881173e188e96aed8e3fe0abae689d0b076"]
	, "callback-subtype": ["3ef94ab14315cba61710c132ee2c76558d51e61eb578148580ca553fbf2a0877","47bcbbc38981757d317489a8d95ad68beb5eec101eef3a0cc787ad1f9c517ff8"]
};

export const stockFieldSuites=Object.freeze(Object.keys(pins));

/**
 * Check the original product identity and its complete named-client record.
 *
 * @param suite - Field or checked-callback selection.
 * @param mode - One of control or repair.
 */
export async function stockFieldOrigin(suite,mode)
{
	assert.ok(Object.hasOwn(pins,suite)&&["control","repair"].includes(mode));
	const repair=mode==="repair",callback=suite.startsWith("callback-");
	const stem=(repair?"package-repair-f3376a0":"successor-c601940")+"/npm-"+suite;
	const file=stem+(callback?"":"-fields")+(repair?"":"-hosted")+".json";
	const raw=await readFile(new URL("../../docs/evidence/"+file,import.meta.url)),parent=sha256(raw);
	assert.equal(parent,pins[suite][Number(repair)]);
	const r=JSON.parse(raw),expected=callback?r.named:r.checked;
	assert.deepEqual([r.suite,expected.candidate,expected.verifier],[suite,repair?workshopPackageProduct:successorNpmProduct,r.verifier]);
	return {raw,parent,r,expected,repair,callback};
}
