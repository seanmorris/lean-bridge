/** @file Opt selected integration builds into kits prepared by this runner. */
import assert from "node:assert/strict";
import { isAbsolute } from "node:path";

/**
 * Translate the trusted step output only at the selected producer call site.
 * The ordinary process environment and all other producers stay cold.
 *
 * @param json - Independent outputs from prepare-consumer-gmp.
 */
export function consumerGmpEnvironment(json = process.env.LEAN_BRIDGE_CONSUMER_GMP)
{
	if(json === undefined || json === "") return {};
	const kits = JSON.parse(json), environment = {};
	for(const variant of ["TASK", "PRIVATE"])
	{
		const { root, identity } = kits[variant];
		assert.ok(isAbsolute(root));
		assert.match(identity, /^[a-f0-9]{64}$/u);
		environment[`LEAN_BRIDGE_${variant}_GMP_ROOT`] = root;
		environment[`LEAN_BRIDGE_${variant}_GMP_SHA256`] = identity;
	}
	assert.notEqual(kits.TASK.root, kits.PRIVATE.root);
	assert.notEqual(kits.TASK.identity, kits.PRIVATE.identity);
	return environment;
}
