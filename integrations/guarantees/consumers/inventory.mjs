/** @file Report all observed profiles, with optional offline archive checks. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkClientSets } from "./check-client-sets.mjs";
import { inventoryInstalled } from "./installed-inventory.mjs";

const { values } = parseArgs({ options: {
	reports: { type: "string" }
	, handoffs: { type: "string" }
	, controls: { type: "boolean" }
} });
if(values.controls && !values.handoffs) throw new Error("--controls requires --handoffs");
const root = values.reports ?? fileURLToPath(new URL(".", import.meta.url));
const cache = new Map();
const data = inventoryInstalled(name => {
	if(!cache.has(name))
		cache.set(name, JSON.parse(readFileSync(resolve(root, name + "-evidence.json"), "utf8")));
	return cache.get(name);
}, { historical: values.reports === undefined });
const { reports, dedicated, archiveOnly } = data;
let issues = data.issues;
let checked = null;
if(values.handoffs)
{
	const map = JSON.parse(readFileSync(values.handoffs, "utf8"));
	const dir = dirname(resolve(values.handoffs));
	const locate = (...key) => {
		const path = map[key.join("/")];
		return path && resolve(dir, path);
	};
	const result = await checkClientSets(data, locate);
	issues = result.issues;
	checked = { handoffs: result.handoffs, matches: result.matches };
	if(values.controls)
	{
		const { checkHandoffControls } = await import("./handoff-controls.mjs");
		checked.controls = await checkHandoffControls(data, result, locate);
	}
}
const report = {
	kind: "installed-client-inventory", schemaVersion: 1
	, issues, archiveOnly, reports, dedicated, checked
};
console.log(JSON.stringify(report, null, 2));
if(issues.length) process.exitCode = 1;
