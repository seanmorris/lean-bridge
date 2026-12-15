/** @file Share completed, argument-free regression checks within one source table. */
import { AsyncLocalStorage } from "node:async_hooks";

const passes = new AsyncLocalStorage();

/**
 * Check every path and digest, including each nested predecessor table.
 * Independent or concurrent traversals must never inherit earlier results.
 *
 * @param hashes - Source identities from the receipt under review.
 * @param check - The original path and digest verifier.
 */
export async function checkGraphSources(hashes, check)
{
	const visit = async () => {
		for(const [path, hash] of Object.entries(hashes)) await check(path, hash);
	};
	if(passes.getStore()) return visit();
	const completed = new Map();
	try
	{
		await passes.run(completed, visit);
	}
	finally
	{
		completed.clear();
	}
}

/**
 * Reuse only a successful whole-receipt check. Callers still have to
 * authenticate their own input and find its particular baseline.
 *
 * @param verify - Fixed, parameterless verifier for one regression receipt.
 */
export async function graphReceipt(verify)
{
	const completed = passes.getStore();
	if(!completed) return verify();
	if(completed.has(verify)) return completed.get(verify);
	const result = await verify();
	completed.set(verify, result);
	return result;
}
