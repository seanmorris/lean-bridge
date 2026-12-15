/** @file Bind ordinary and reviewed builds to the original portable callers and exact package archives. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const pins={defaults: "a1c150d4e4fa8449829b09fc9f80c63020f06b8795b8474570c8042cb679114f",dependent: "4f67fe8102812e8b410293cc5274e9fec96ce3ce9aa1a53ffafa6699aa1b3af0"};
const hash=v=>sha256(canonicalJson(v));
/**
 * Read the original portable signature builds.
 *
 * @param suite - Selected application or signature suite.
 */
export async function portableSignatureHistory(suite)
{
	assert.ok(Object.hasOwn(pins,suite));const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/portable-"+suite+".json",import.meta.url));
	assert.equal(sha256(b),pins[suite]);return JSON.parse(b);
}
/**
 * Compare the author inputs with the original suite.
 *
 * @param suite - Selected application or signature suite.
 * @param history - Original producer records before the repair.
 * @param sources - Source identities for the downstream application.
 */
export function checkPortableSignatureInputs(suite,history,sources)
{
	assert.equal(hash(history),pins[suite]);const copy="tests/helpers/copied-fixture-install.mjs",system="tests/managed-dependent-fin.test.mjs";
	for(const {sources: before} of Object.values(history.groups))
	{
		const after={...before};assert.equal(after[copy],"d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5");
		// The changed helper branch installs C-family binaries. The Python, Ruby and Rust applications are unchanged.
		after[copy]="d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707";
		if(suite==="dependent")
		{
			assert.equal(before[system],"4e27561d262932421e964ffc59e40f3d3bd34e0aaa0c72d4fc4973f7f7f019ea");
			// This test file gained evidence collection for C, C++ and WIT. Do not substitute its generic test for a public caller.
			after[system]="4ff43b94dd99ea011bced35327c9f3cec5812bc24febc949a2da4834dbfd2469";
		}
		assert.deepEqual(sources,after);
	}
}
/**
 * Check a portable signature build against its configuration and control.
 *
 * @param c - Recorded application or producer evidence.
 * @param original - Original input or control for this comparison.
 * @param config - Original author and consumer configuration.
 * @param review - Reviewed binding input.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkPortableSignatureBuild(c,original,config,review,roots)
{
	const {pass,route,release}=original;
	assert.deepEqual(c,{
		product: workshopPackageProduct
		, pass
		, route
		, author: c.author
		, output: c.output
		, cache: {policy: "off",directory: null}
		, targets: ["pypi","rubygems","cargo"]
		, config
		, review
		, tree: release.sourceTree
		, binding: release.binding
		, model: release.model
		, receipt: release.receipt
		, archives: release.archives});
	for(const k of [c.author,c.output])
	{assert.match(k,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(k),"cold build root reused");roots.add(k);}
}
