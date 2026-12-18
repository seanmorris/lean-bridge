/** @file Bind the 32-bit PHP deployment to its Composer API, npm component and npm runtime. */
import assert from "node:assert/strict";

/**
 * Verify the target-specific graph against the outer receipt before the
 * candidate test removes its producer tree. This is not an execution receipt.
 *
 * @param model - PHP-Wasm component model, not the native model.
 * @param set - PHP-Wasm packager's original subreceipt.
 * @param packages - Outer package-set entries copied to the clean consumer.
 */
export function checkPhpWasmHandoff(model,set,packages)
{
	assert.equal(model.pointerBits,32); assert.deepEqual(model.component,set.component);
	assert.deepEqual([set.schemaVersion,set.kind,set.profile],[1,"lean-bridge-php-wasm-copied-package-set","php-wasm-copied-loading-v1"]);
	assert.match(set.runtimeIdentity,/^[0-9a-f]{64}$/u);
	const roles=["api","component","runtime"],entry=role=>packages.find(p=>p.role===role);
	assert.deepEqual(packages.map(p=>p.role).sort(),roles); assert.deepEqual(set.archives.map(a=>a.role).sort(),roles);
	assert.equal(entry("runtime").name,"@lean-bridge/php-wasm-copied-runtime");
	const dep=({ecosystem,name,version})=>({ecosystem,name,version});
	const coordinate=d=>d.ecosystem+":"+d.name.toLowerCase()+"@"+d.version;
	for(const role of roles)
	{
		const p=entry(role),a=set.archives.find(v=>v.role===role);
		assert.deepEqual([p.target,p.profile,p.ecosystem,p.runtimeIdentity,p.runtimeDelivery],["php-wasm","php-wasm-copied-v1",role==="api" ? "composer" : "npm",set.runtimeIdentity,role==="runtime" ? "provided" : "dependency"]);
		assert.deepEqual(dep(a),dep(p)); assert.match(a.archive,/^[\w.@+-]+\.(?:tgz|zip)$/u); assert.ok(a.archive.endsWith(role==="api" ? ".zip" : ".tgz"));
		assert.match(a.sha256,/^[0-9a-f]{64}$/u); assert.ok(Number.isSafeInteger(a.bytes) && a.bytes>0);
		assert.deepEqual(p.artifacts,[{path: "packages/php-wasm/archives/"+a.archive,bytes: a.bytes,sha256: a.sha256}]);
		const required=role==="runtime" ? [] : role==="component" ? [dep(entry("runtime"))] : [dep(entry("runtime")),dep(entry("component"))];
		assert.deepEqual(p.requires,required.sort((x,y)=>coordinate(x)<coordinate(y)?-1:coordinate(x)>coordinate(y)?1:0));
	}
}
