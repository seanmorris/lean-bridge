/** @file Compare the installed npm package and gallery against the shared corpus. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Test one-shot decisions and reuse the snapshot across actions.
 *
 * @param api Generated policy exports.
 */
export function verifyVectors(api)
{
	const vectors = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url)));
	for(const { name, model, action, expected } of vectors)
	{
		assert.deepEqual(api.evaluate(model, action), expected, name);
		const snapshot = api.prepare(model);
		if("error" in expected)
		{
			assert.deepEqual(snapshot, expected, name);
			continue;
		}
		assert.ok(snapshot.ok, name);
		try
		{
			assert.deepEqual(api.query(snapshot.ok, action), expected.ok, name);
			assert.deepEqual(api.query(snapshot.ok, 1), api.evaluate(model, 1).ok, name);
		}
		finally
		{ snapshot.ok.dispose(); }
		assert.throws(() => api.query(snapshot.ok, action));
	}
	return vectors.length;
}
