/** @file Compare the installed JS package with the Python and direct Lean runs. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalize } from "@lean-bridge/l4yaml";
import { checkKeys } from "./check-keys.mjs";
import { scenarios } from "./scenarios.mjs";

const compare = (cases, results) => {
	assert.equal(cases.length, results.length);
	for(const [i, input] of cases.entries())
	{
		const [tag, value] = results[i];
		assert.deepEqual(normalize(input), { [tag]: value });
	}
};
const read = filename => JSON.parse(readFileSync(new URL(filename, import.meta.url), "utf8"));
compare(read("cases.json").map(([, , input]) => input), read("installed.json").actual);
compare(scenarios.flatMap(s => s.variants.map(([, input]) => input)), read("expected.json"));
await checkKeys(normalize);
