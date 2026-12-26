/** @file Run the same mapping key regressions in the installed npm package and the browser. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Compare the public export with the native pilot, then read each successful result again.
 *
 * @param normalize - Call the installed package locally or in a browser page.
 */
export async function checkKeys(normalize)
{
	const { documents } = JSON.parse(readFileSync(new URL("backport.json", import.meta.url)));
	assert.ok(documents.length > 0, "Missing mapping key regressions");
	const failures = [];
	for(const { name, input, pilot: [tag, text] } of documents)
	{
		try
		{
			const expected = { [tag]: text };
			assert.deepEqual(await normalize(input), expected, name);
			if(tag === "ok") assert.deepEqual(await normalize(text), expected, name + ": second pass");
		}
		catch(error)
		{
			failures.push(new Error(name + ": " + error.message, { cause: error }));
		}
	}
	if(failures.length) throw new AggregateError(failures, failures.map(error => error.message).join("\n"));
}
