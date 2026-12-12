/** @file Count repaired exchanges only from the three original uploads in the same successful job. */
import assert from "node:assert/strict";
import {compareRepairedExchanges} from "./repaired-npm-exchange-deliveries.mjs";
const uploads={
	ticket: [16629715046,7927177,"sha256:78ec3e5fecb617826194a1b8f7ef544515e4d112b27ebfa6ce9f7b977f166c7e"]
	, tariff: [16629616774,7083658,"sha256:97cc43b9a38fc6e7c66ad78ef6c233e0ecc6a0f064b5fe8f8261e3a1942e3eb9"]
	, "application-callbacks": [16629203456,7109286,"sha256:1cfd0feef59c6b991781d18cfb9924dcef77b8a9fa8263c07dca7f04f662dc1c"]
};
/**
 * Reconcile rebuilt packages and independent installations against their historical controls.
 *
 * @param parents - Previous product's three authenticated npm receipts.
 * @param bundle - Canonical suite receipts assembled after the entire CI job finished.
 * @param existing - Positions already credited to this product.
 */
export function repairedNpmExchangePositions(parents,bundle,existing)
{
	assert.equal(bundle.scope,"reinstalled-repaired-npm-exchanges");
	assert.deepEqual(Object.keys(bundle.suites).sort(),Object.keys(uploads).sort());
	const positions=[];
	for(const [suite,[upload,bytes,digest]] of Object.entries(uploads))
	{
		const r=bundle.suites[suite];assert.equal(r.suite,suite);
		assert.deepEqual(r.hosted,{run: 49000746039,job: 150716655605,attempt: 1,conclusion: "success",suiteConclusion: "success",upload,bytes,digest});
		assert.equal(r.log,"4c1b1ceeca9be03c7a9f4ed86a239798bd22506cece3f70463d1d5284530e071");
		assert.deepEqual(r.deliveries,compareRepairedExchanges(parents[suite],r));
		positions.push(...r.positions);
	}
	assert.equal(positions.length,120);assert.equal(new Set(positions).size,120);
	assert.ok(positions.every(id=>!existing.has(id)));assert.deepEqual(positions.sort(),bundle.positions);return positions;
}
