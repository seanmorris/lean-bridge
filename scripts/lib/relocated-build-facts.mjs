/** @file Compare retained build captures without treating temporary paths as product inputs. */
import assert from "node:assert/strict";

/**
 * Keep every recorded field except the two location digests. Each suite also
 * checks uniqueness across its passes, routes and any additional build roots.
 *
 * @param capture - Compiler capture from one isolated project and output tree.
 */
export function relocatedBuildFacts(capture)
{
	const {author,output,...facts} = capture;
	assert.match(author,/^[a-f0-9]{64}$/u);
	assert.match(output,/^[a-f0-9]{64}$/u);
	assert.notEqual(author,output,"Project and output roots must be distinct");
	return facts;
}

/**
 * Managed signature captures also record their position in the build pair.
 *
 * @param capture - First or second managed signature build.
 */
export function managedSignatureFacts(capture)
{
	const {pass,...facts} = relocatedBuildFacts(capture);
	assert.ok(pass==="first" || pass==="second","Unknown managed build pass");
	return facts;
}
