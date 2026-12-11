/** @file A position needs a real positive result on both libraries, on the same route and host. */
import assert from "node:assert/strict";

/**
 * The two collections are already authenticated positive case IDs; never union them.
 *
 * @param shop - Positions positively exercised by the Shop package.
 * @param telemetry - Positions positively exercised by the Telemetry package.
 * @param route - Exact author route for this comparison.
 */
export function pairedOraclePositions(shop,telemetry,route)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	for(const ids of [shop,telemetry])
	{
		assert.ok(ids instanceof Set && ids.size);
		for(const id of ids)
		{
			const parts=id.split("/");assert.equal(parts.length,4);assert.equal(parts[2],route,"Mixed author routes");
		}
	}
	return new Set([...shop].filter(id=>telemetry.has(id)));
}
