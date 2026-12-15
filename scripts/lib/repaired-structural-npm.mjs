/** @file Join a direct scalar Subtype parameter to two separately built, exact npm releases per author route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const structuralNpmFixture="tests/structural-subtype-npm-installed.test.mjs";
export const structuralNpmOrigin={run: 49024476092,job: 150793643841,verifier: "598051da42b656efddf831032d444b0ba9b87e95"};
export const structuralNpmInputs={
	[structuralNpmFixture]: "ffb3335a5574259c6de5ad9bf4008a7a2a4c4ae4"
	, "tests/fixtures/onboarding/structural-subtypes": "aad4dd8fd11916b3968e5bdfafdd0fbbf83bf0e3"
	, "tests/fixtures/structural-subtype-consumers": "6f0b460884ace8ede0ac831fbcfa50aa3597920c"
	, "tests/helpers/structural-subtype-installed-fixture.mjs": "75644a42b26574eddbb11ad5edae32dc35282c50"
	, "tests/helpers/structural-subtype-browser.mjs": "32566359dbf31adc2cd4c0cd64ba9f4c5f94ab55"
};
const configs={ordinary: "af20129aee9a067108b8a72acacf58b695f17137377c22a88bc544fdf75d7d0a",reviewed: "eacdd5fd78dbfa1ffc73512bcae8a3fe9d2242cb9f65be97ecbbb131bf610f77"};
/**
 * Reject refinements on a result, callback or field masquerading as a direct argument.
 *
 * @param ir - IR obtained from the installed package or independently reviewed author fixture.
 */
export function structuralNpmArgument(ir)
{
	const rows=ir.declarations.filter(d=>d.id==="lean:StructuralSubtypes.scalar");assert.equal(rows.length,1);
	const [d]=rows;assert.equal(d.kind,"function");assert.equal(d.parameters.length,1);assert.equal(d.parameters[0].ownership,"copy");
	const site={declaration: d.source.declaration,carrier: d.parameters[0].type,refinement: d.source.extensions["lean-lang.org/refinements"].parameters};
	assert.deepEqual(site,{declaration: "StructuralSubtypes.scalar",carrier: {kind: "primitive",name: "nat"},refinement: [{kind: "subtype",constructor: "StructuralSubtypes.checkedPositive"}]});
	return site;
}
/**
 * Reject shared author or output directories, warm caches, and archive, IR or author mismatches.
 *
 * @param routes - Captures from actual compiler and packaging calls on both source routes.
 */
export function checkStructuralNpmRoots(routes)
{
	assert.deepEqual(Object.keys(routes).sort(),["ordinary","reviewed"]);const roots=new Set();
	for(const [route,both] of Object.entries(routes))
	{
		assert.deepEqual(both.map(o=>o.pass),["author-0","author-1"]);let first;
		for(const {pass,author,output,...v} of both)
		{
			for(const path of [author,output])
			{assert.match(path,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(path));roots.add(path);}
			assert.deepEqual([v.cache,v.targets,v.config],[{policy: "off",directory: null},["npm"],configs[route]]);
			for(const k of ["binding","bundleSha","plan","ir","receipt","component","runtime"])assert.match(v[k],/^[a-f0-9]{64}$/u);
			if(pass==="author-0")first=v;else assert.deepEqual(v,first);
		}
	}
	assert.equal(roots.size,8);return sha256(canonicalJson(routes));
}
