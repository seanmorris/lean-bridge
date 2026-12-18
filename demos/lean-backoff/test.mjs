/** @file Verify positive delays, saturation, typed failure and deterministic replay. */
import test from "node:test";
import assert from "node:assert/strict";
import * as api from "./runtime.mjs";
import { delay } from "./reference.mjs";
import { simulate } from "./scenario.mjs";
test("seeded delays and finite attempts", () => {
	for(let i = 0; i < 256; i++)
{
		const seed = Math.imul(i, 2654435761) >>> 0;
		assert.equal(api.delay(2, 79, i, seed), delay(2, 79, i, seed));
		assert.equal(api.ceiling_ms(2, 79, i), Math.min(79, 2 ** (i + 1)));
}
	assert.throws(() => api.delay(0, 4, 0, 0), api.EIO_Backoff_delay);
	const config = { clients: 40, capacity: 4, outage: 5, seed: 71, limit: 8 };
	const runs = simulate(api, config);
	assert.deepEqual(runs, simulate(api, config));
	for(const frames of runs)
{
		const end = frames.at(-1);
		assert.equal(end.done + end.expired, 40);
		assert(end.total <= 320);
}
});
