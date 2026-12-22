/** @file Compare installed Node calls with browser, React, and worker rejections. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { collectChecks, runtimeInventory } from "./rejection-inventory.mjs";

const root = resolve(process.argv[2]);
const read = path => readFileSync(path, "utf8");
const saved = name => JSON.parse(read(new URL(name + "-evidence.json", import.meta.url)));
const expected = {
	intervals: "interval.reversed"
	, callbacksubtypes: "validation.callback.recovery"
	, "@owned/borrow": 1, "@owned/transfer": "TypeError"
};
const routes = ["ordinary", "reviewed"];
const engines = ["chromium", "firefox", "webkit"];
const checks = [];
const installed = saved("node");
const clients = routes.flatMap(route => Object.keys(expected).map(coordinate => ({ route, coordinate })));
assert.deepEqual(installed.evidence.map(({ route, coordinate }) => ({ route, coordinate })), clients);
const probe = `
const name = process.argv[1];
const { exercise } = await import(process.argv[2]);
const api = await import(name);
const checked = await import(name + "/checked");
console.log(JSON.stringify(exercise(name, api, checked)));
`;
const exercise = new URL("web-calls.mjs", import.meta.url);
assert.equal(sha256(read(exercise)), saved("browser").checksSha256);
for(const { route, coordinate, componentSha256, checkSha256 } of installed.evidence)
{
	const label = route + "/" + coordinate;
	const cwd = join(root, route, coordinate.split("/").at(-1), "client");
	checks.push(["node-javascript/" + label, () => {
		assert.equal(sha256(read(join(cwd, "check.mjs"))), checkSha256);
		const run = args => execFileSync(process.execPath, args, { cwd, env: {}, timeout: 30000, encoding: "utf8" });
		run(["check.mjs"]);
		run(["typed.mjs"]);
		const rejection = JSON.parse(run(["--input-type=module", "-e", probe, coordinate, exercise.href]));
		const result = runtimeInventory({ rejection: expected[coordinate] }, [["rejection", rejection]]);
		return { ...result, componentSha256 };
	}]);
}

// Compare behavior before inspecting recorded versions and hashes.
for(const profile of ["javascript", "react", "worker"])
{
	checks.push(["browser-" + profile, () => {
		const report = JSON.parse(read(join(root, "browser-" + profile + ".json")));
		const rows = [], controls = {};
		for(const engine of engines)
		{
			for(const { route, coordinate } of clients)
			{
				const owned = coordinate.startsWith("@owned/");
				const value = expected[coordinate];
				controls[[engine, route, coordinate].join("/")] = {
					rejection: profile === "react" ? String(value) : value
					, ...profile === "react" ? { cleanups: 6, canceled: 2, released: owned ? 6 : 0 } : {}
					, ...profile === "worker" ? { foreignToken: "rejected", ticket: owned ? "rejected" : null, workers: 2 } : {}
				};
			}
		}
		for(const { engine, clients: cases } of report.runs)
		{
			for(const c of cases)
			{
				const key = [engine, c.route, c.coordinate].join("/");
				const keys = Object.keys(controls[key] ?? {});
				rows.push([key, Object.fromEntries(keys.map(field => [field, c[field]]))]);
			}
		}
		return runtimeInventory(controls, rows);
	}]);
}
const results = await collectChecks(checks);
const snapshots = [
	["node-typescript", "node"], ["browser-javascript", "browser"]
	, ["browser-react", "react"], ["browser-worker", "worker"]
];
for(const [profile, name] of snapshots)
{
	try
	{
		const report = JSON.parse(read(join(root, profile + ".json")));
		assert.deepEqual(report, saved(name));
	}
	catch(error)
	{ results.issues.push(profile + ": " + error.message); }
}
if(results.issues.length)
{
	console.error(results.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(results.results, null, 2));
