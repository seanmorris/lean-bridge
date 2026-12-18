/** @file Validate the actual PHP output for every installed VM, autoloader and loading policy. */
import assert from "node:assert/strict";
import {checkPhpWasmLoadMatrix} from "../../tests/helpers/php-wasm-load-matrix.mjs";

/**
 * Validate forwarding, release, shutdown and refresh for all eight independent environments.
 *
 * @param observations - Original observed PHP output, not just test names.
 * @param fields - Select the boundary program or the original nested-forwarding client.
 */
export function checkZendPrices(observations,fields)
{
	checkPhpWasmLoadMatrix(observations);
	const expected=[0n,40n,4294967294n].map(n=>[n,43,44,2,...[2n,3n,4n].map(k=>BigInt.asUintN(32,n+k))].map(String));
	for(const {result} of observations)
	{
		const {bindingShutdown,refreshed,direct,...other}=result;
		assert.equal(bindingShutdown.length,2);assert.ok(Number.isSafeInteger(bindingShutdown[0]) && bindingShutdown[0]>0);assert.equal(bindingShutdown[1],0);
		assert.deepEqual(refreshed,["42",0]);
		if(fields)
		{assert.deepEqual(direct,{baseline: 0});assert.deepEqual(other,{rows: expected});}
		else
		{
			assert.ok(Number.isSafeInteger(direct.held) && direct.held>0);
			assert.deepEqual(direct,{baseline: 0,expired: 0,held: direct.held,forward: 0,nested: 0,fresh: 0});
			assert.deepEqual(other,{application: ["42","43","47",["0","2","3","7"]]});
		}
	}
}
