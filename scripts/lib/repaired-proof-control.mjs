/** @file Keep pre-backend proof refusals separate from installed calls. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {inspectProofControl,proofHash,proofProduct} from "./successor-proof-control.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Validate references to complete, identical compiler reports. The historical job did not
 * build the repaired product; its archive supplies the retained report bytes only.
 *
 * @param r - Compact record of the two fresh, relocated passes.
 * @param previous - Previously authenticated first-attempt hosted receipt.
 */
export function repairedProofControlPositions(r,previous)
{
	const digest=sha256(previous);assert.equal(digest,"cf5b154a06734dcd9d1b300de9a7bdba9543b1e514917f2c4ff556c53be9114a");
	const old=JSON.parse(previous),routes=old.routes;
	assert.deepEqual([r.scope,r.product,r.compiler,r.installedCalls],["two-local-repaired-compiler-controls-no-installed-calls",workshopPackageProduct,old.compiler,0]);
	assert.deepEqual(r.historical,{product: proofProduct,run: old.hosted.run,receipt: digest,matchingReports: {ordinary: true,reviewed: true}});
	assert.deepEqual(Object.keys(r.inputs).sort(),["package-lock.json","schema","src","tests/fixtures/onboarding/direct-proof-erasure"]);
	for(const id of Object.values(r.inputs))assert.match(id,/^[a-f0-9]{40}$/u);
	const expected=Object.fromEntries(Object.entries(routes).map(([key,report])=>{
		assert.equal(report.elaboration.leanCompilerSha256,r.binarySha256);return [key,proofHash(report)];
	}));
	assert.deepEqual(r.passes,[expected,expected]);const positions=inspectProofControl(routes);assert.deepEqual(r.positions,positions);
	assert.deepEqual(old.positions,positions);return positions;
}
