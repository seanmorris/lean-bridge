/** @file Bind each recursive field execution to the actual uncached compiler invocation and its release. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portablePacketPins} from "./candidate-portable-packet-inputs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Check a recursive Packet compiler capture against the author configuration.
 *
 * @param c - Recorded application or producer evidence.
 * @param options - Expected Packet author inputs and release identity.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.pass - First or second isolated build.
 * @param options.config - Original author and consumer configuration.
 * @param options.review - Reviewed binding input.
 * @param options.release - Release identity from the producer.
 * @param options.roots - Previously seen build roots used to check isolation.
 */
export function checkRecursivePacketCapture(c,{route,pass,config,review,release,roots})
{
	assert.ok(Object.hasOwn(portablePacketPins.recursive.trees,route));
	assert.ok(["first","second"].includes(pass));
	assert.deepEqual(c,{product: workshopPackageProduct,route,pass,project: c.project,output: c.output,cache: {policy: "off",directory: null},targets: ["pypi","rubygems","cargo"],config: hash(config),review: route==="reviewed-ir"?hash(review):null,tree: portablePacketPins.recursive.trees[route],binding: release.binding,model: release.model,receipt: release.receipt,archives: release.archives});
	assert.equal(c.tree,release.sourceTree);
	if(route==="reviewed-ir")assert.equal(c.review,portablePacketPins.recursive.review);
	for(const h of [c.project,c.output])
	{assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(h),"reused compiler path");roots.add(h);}
}
