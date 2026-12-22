/** @file Report all observed profiles, with optional offline archive checks. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkClientSets } from "./check-client-sets.mjs";
import { inventoryInstalled } from "./installed-inventory.mjs";

const { values } = parseArgs({ options: {
	reports: { type: "string" }, handoffs: { type: "string" }
} });
const root = values.reports ?? fileURLToPath(new URL(".", import.meta.url));
const cache = new Map();
const data = inventoryInstalled(name => {
	if(!cache.has(name))
		cache.set(name, JSON.parse(readFileSync(resolve(root, name + "-evidence.json"), "utf8")));
	return cache.get(name);
});
const { reports, dedicated, archiveOnly } = data;
let issues = data.issues;
let checked = null;
if(values.handoffs)
{
	const map = JSON.parse(readFileSync(values.handoffs, "utf8"));
	const dir = dirname(resolve(values.handoffs));
	const result = await checkClientSets(data, (...key) => {
		const path = map[key.join("/")];
		return path && resolve(dir, path);
	});
	issues = result.issues;
	checked = { handoffs: result.handoffs, matches: result.matches };
}
const report = {
	kind: "installed-client-inventory", schemaVersion: 1
	, issues, archiveOnly, reports, dedicated, checked
};
console.log(JSON.stringify(report, null, 2));
if(issues.length) process.exitCode = 1;
