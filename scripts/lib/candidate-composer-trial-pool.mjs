/** @file De-duplicate the offline feed and tool inventories without discarding a single observed file. */
import assert from "node:assert/strict";
import {phpHash} from "./candidate-composer-signatures.mjs";
const host="php-native";
/**
 * Replace repeated trial data with references to the shared pool.
 *
 * @param trial - Recorded application trial.
 * @param pool - Shared storage for repeated trial values.
 */
export function encodeComposerTrial(trial,pool)
{
	const copy=structuredClone(trial);
	for(const obs of copy.clients[host].observations)for(const key of ["feed","tools"])
	{
		const value=obs[key],h=phpHash(value);if(Object.hasOwn(pool,h))assert.deepEqual(pool[h],value);else pool[h]=value;obs[key]=h;
	}
	return copy;
}
/**
 * Recover a trial and record the pool entries it actually used.
 *
 * @param trial - Recorded application trial.
 * @param pool - Shared storage for repeated trial values.
 * @param used - Referenced entries encountered while decoding the trial.
 */
export function decodeComposerTrial(trial,pool,used)
{
	const copy=structuredClone(trial);
	for(const obs of copy.clients[host].observations)for(const key of ["feed","tools"])
	{
		const h=obs[key];assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(Object.hasOwn(pool,h));assert.equal(phpHash(pool[h]),h);
		used.add(h);obs[key]=pool[h];
	}
	return copy;
}
