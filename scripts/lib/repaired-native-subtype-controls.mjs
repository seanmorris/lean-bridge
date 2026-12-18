/** @file Compare C-family callback Subtype callers, build inputs, exact packages and deployed outcomes against c601940. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {stockSubtypePositions} from "./successor-subtype-upload.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const copy="tests/helpers/copied-fixture-install.mjs",args="tests/helpers/pkg-config-arguments.mjs";
/**
 * Load the original native callback Subtype control.
 */
export async function nativeSubtypeControl()
{
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/native-callback-subtypes.json",import.meta.url));
	assert.equal(sha256(b),"2d22c8573b61ce6b745e731e0fea77f211251b67589534e0545951d14e890d80");const h=JSON.parse(b);assert.equal(stockSubtypePositions(h).length,8);return h;
}
/**
 * Validate repaired native Subtype inputs against the original source.
 *
 * @param old - Original package record for the same author routes.
 * @param source - Original source or archive input.
 */
export function repairedNativeSubtypeInputs(old,source)
{
	assert.equal(sha256(canonicalJson(old)),"2d22c8573b61ce6b745e731e0fea77f211251b67589534e0545951d14e890d80");
	assert.equal(old.inputs[copy],"625e746164ec27fab4cf42b95e82967a9fafabdc9623a3be30b28e540fcca83c");
	assert.deepEqual([source.product,source.authors,source.contract,source.inputs],[
		workshopPackageProduct,old.authors,old.contract
		, {...old.inputs,[copy]: "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707",[args]: "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"}]);
}
/**
 * Compare native Subtype calls and installed packages with the original control.
 *
 * @param old - Original package record for the same author routes.
 * @param pass - First or second isolated build.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param packs - Published packages for the application and its peer.
 * @param observed - Public operations and results recorded by the client.
 */
export function repairedNativeSubtypeCalls(old,pass,route,packs,observed)
{
	assert.ok(["first","second"].includes(pass)&&["ordinary","reviewed"].includes(route));
	assert.deepEqual(packs,old.trials.find(t=>t.pass===pass).packs[route]);
	assert.deepEqual(Object.keys(observed).sort(),["c","cpp"]);
	for(const h of ["c","cpp"])
	{
		const before=old.observations[pass].traces[route][h],after=observed[h];
		for(const k of ["archive","binding","caller","receipt","manifest","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
			assert.deepEqual(after[k],before[k],h+"/"+route+"/"+k);
	}
}
