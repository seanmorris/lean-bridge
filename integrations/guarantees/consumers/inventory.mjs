/** @file Report all observed profiles, with optional offline archive checks. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkClientSets, checkProjectSources, reconcileCollections, targets } from "./check-client-sets.mjs";
import { inventoryInstalled } from "./installed-inventory.mjs";
import { bridgeRevision } from "./fixture-source.mjs";
import { clientGates, gateHandoff } from "./client-gates.mjs";

const { values } = parseArgs({ options: {
	reports: { type: "string" }
	, collected: { type: "string" }
	, "from-gates": { type: "string" }
	, handoffs: { type: "string" }
	, projects: { type: "string" }
	, controls: { type: "boolean" }
	, output: { type: "string" }
} });
if(values.reports && values.collected) throw new Error("Choose either --reports or --collected");
const gates = values["from-gates"];
if(gates !== undefined && (!gates || !values.collected || values.handoffs !== undefined || values.projects !== undefined))
	throw new Error("--from-gates requires --collected and replaces --handoffs and --projects");
if(values.output && !values.controls) throw new Error("--output requires --controls");
if(values.controls && !values.handoffs && !gates) throw new Error("--controls requires --handoffs or --from-gates");
if(values.projects !== undefined && !values.handoffs) throw new Error("--projects requires --handoffs");
const historical = values.reports === undefined && values.collected === undefined;
const root = values.reports ?? values.collected ?? fileURLToPath(new URL(".", import.meta.url));
const cache = new Map();
const data = inventoryInstalled((name, profile, family) => {
	let file = name + "-evidence.json";
	if(values.collected)
	{
		const target = family === "php" ? profile : targets[family];
		if(target === "npm") file = (name === "node" && profile !== "node-typescript" ? "node-javascript" : profile) + ".json";
		file = target + "/" + file;
	}
	if(!cache.has(file)) cache.set(file, JSON.parse(readFileSync(resolve(root, file), "utf8")));
	return cache.get(file);
}, { historical });
const { reports, dedicated, archiveOnly } = data;
let issues = data.issues;
let checked = null;
if(values.handoffs || gates)
{
	const revision = gates ? bridgeRevision() : null;
	const targetRoot = target => resolve(gates, target);
	let locate;
	if(gates) locate = (target, route, name) => gateHandoff(targetRoot(target), target, route, name);
	else
	{
		const map = JSON.parse(readFileSync(values.handoffs, "utf8"));
		const dir = dirname(resolve(values.handoffs));
		locate = (...key) => {
			const path = map[key.join("/")];
			return path && resolve(dir, path);
		};
	}
	const result = await checkClientSets(data, locate, gates ? clientGates(targetRoot, revision) : null);
	if(values.collected)
		reconcileCollections(data, result, target =>
			JSON.parse(readFileSync(resolve(root, target, "checks.json"), "utf8")));
	issues = result.issues;
	checked = { handoffs: result.handoffs, matches: result.matches };
	if(gates)
	{
		checked.revision = revision;
		checked.sourceProjectsMatched = await checkProjectSources(result, key => {
			const [target, route, name] = key.split("/");
			return resolve(targetRoot(target), "inputs", route, name);
		});
	}
	if(values.projects !== undefined)
	{
		const projects = JSON.parse(readFileSync(values.projects, "utf8"));
		const base = dirname(resolve(values.projects));
		checked.sourceProjectsMatched = await checkProjectSources(result, key => projects[key] && resolve(base, projects[key]));
	}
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
else if(values.output)
{
	const { saveInventory } = await import("./save-inventory.mjs");
	await saveInventory(resolve(values.output), report, historical);
}
