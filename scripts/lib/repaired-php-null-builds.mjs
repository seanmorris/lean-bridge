/** @file Bind each original PHP nullable contract to its own immutable inputs and actual repaired build. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const pins={"php-native": "23afa897c23e561a5f4ba1156fee882f7fd67c9aaa68de0632b350befb38ff50","php-wasm": "6e7ba2067bf452b92485f5e482594416e365e3d45dccaf5b673de16d439189ef"};
/**
 * Load the HostNull build control for the PHP profile.
 *
 * @param profile - Selected host and toolchain profile.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function phpNullBuildControl(profile,inputs)
{
	assert.ok(Object.hasOwn(pins,profile));const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/php-host-null-"+(profile==="php-native"?"native":"wasm")+".json",import.meta.url));
	assert.equal(sha256(b),pins[profile]);const r=JSON.parse(b);assert.equal(r.profile,profile);
	// The shared C-family installer changed its pkg-config arguments and deployment layout. Neither PHP caller uses that branch.
	const helper="tests/helpers/copied-fixture-install.mjs";assert.equal(r.inputs[helper],"d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5");
	assert.deepEqual(inputs,{...r.inputs,[helper]: "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"});return r;
}
/**
 * Validate a PHP HostNull compiler capture against the original control.
 *
 * @param c - Recorded application or producer evidence.
 * @param profile - Selected host and toolchain profile.
 * @param fact - Expected build facts for the selected profile.
 * @param cfg - Export configuration for this package.
 * @param old - Original package record for the same author routes.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkPhpNullCapture(c,profile,fact,cfg,old,roots)
{
	const {route,tree,binding,model,receipt,packages}=fact;assert.deepEqual([route,tree,binding,model],[old.route,old.tree,old.binding,old.model]);
	assert.equal(packages.length,profile==="php-native"?1:3);
	assert.deepEqual(c,{
		profile
		, route
		, tree
		, binding
		, model
		, receipt
		, runtime: fact.profile.runtimeIdentity
		, config: sha256(canonicalJson(cfg))
		, review: route==="ordinary-source"?null:"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633"
		, targets: [profile]
		, cache: {policy: "off",directory: null},author: c.author,output: c.output});
	for(const p of [c.author,c.output])
	{assert.match(p,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(p));roots.add(p);}
}
