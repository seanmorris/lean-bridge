/** @file Require the real ownership test and the original, cache-disabled builds of all four public APIs. */
import assert from "node:assert/strict";
export const repairedOwnerTest="tests/owned-checked-record-native-packaging.test.mjs";
export const repairedOwnerInputs={
	[repairedOwnerTest]: "c081a333564ec988affdc932e9f618b98105e43cf3cd8e35a80122d5d1b3680c"
	, "tests/helpers/copied-fixture-install.mjs": "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"
	, "tests/helpers/owned-native-relocation.mjs": "1c9685fdcccd620c49c813b52b15876a506d3ed4b0853f638eb18edb481f029b"
	, "tests/helpers/stock-native-callers.mjs": "00bc215774c1d565987ef8ba136d88b7c7f791f44e8c2373e4b63bd2d4fad7d3"
	, "tests/helpers/pkg-config-arguments.mjs": "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"
};
/**
 * Require actual independent input/output directories for every build, linked to the model inside each SDK.
 *
 * @param builds - Observations made by the original test as its canonical builds returned.
 * @param results - Reopened package sets and actual caller reports.
 */
export function checkOwnerBuildRoots(builds,results)
{
	const roots=new Set();assert.deepEqual(Object.keys(builds).sort(),["first","second"]);
	for(const pass of ["first","second"])
	{
		const sites=results[pass].sites;assert.equal(sites.length,4);assert.deepEqual(Object.keys(builds[pass]).sort(),sites.map(s=>s.tree).sort());
		for(const s of sites)
		{
			const b=builds[pass][s.tree];assert.deepEqual([b.tree,b.binding,b.cache,b.targets],[s.tree,s.binding,{policy: "off",directory: null},["c","cpp"]]);
			for(const h of [b.author,b.output])
			{assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(h));roots.add(h);}
		}
	}
	assert.equal(roots.size,16);
}
