/** @file Compare the same rejected PHP calls across two typing modes and two release routes. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { collectChecks, runtimeInventory } from "./rejection-inventory.mjs";

const profile = process.argv[2];
assert.ok(["php-native", "php-wasm"].includes(profile));
const wasm = profile === "php-wasm";
const runner = fileURLToPath(new URL(wasm ? "php-wasm.mjs" : "php-names.mjs", import.meta.url));
const roots = process.argv.slice(3);
const packages = ["intervals", "borrow", "transfer", "callbacksubtypes"];
assert.equal(roots.length, packages.length * 2, "Pass ordinary and reviewed releases for each example");

const expected = (name, reviewed) => {
	const base = { otherRoute: ["Error", 0], argument: ["TypeError", 0] };
	if(name === "intervals")
	{
		const rejection = ["LeanIntervals\\LeanBridgeError", 1, "interval.reversed", ["hi"]];
		return { ...base, parameter: reviewed ? "interval" : "value"
			, "width.reversed": rejection
			, "width.checked": rejection
			, "width.recovery": "7" };
	}
	if(name === "callbacksubtypes")
	{
		const rejection = ["LeanCallbacksubtypes\\LeanBridgeError", 1];
		return {
			...base, parameter: reviewed ? "handler" : "callback"
			, "call_host.fallback": [...rejection, "validation.callback.recovery", ["recovery"]]
			, "call_host.before": 0
			, "call_host.result": [...rejection, "validation.callback.result", ["result"]]
			, "call_host.after": 1
			, "call_host.recovery": "1"
		};
	}
	const error = "LeanOwnedAggregates\\LeanBridgeError";
	const borrow = name === "borrow";
	return {
		...base
		, parameter: borrow ? reviewed ? "owner0" : "value" : reviewed ? "arg0" : "ticket"
		, ...borrow ? { "transfer_ticket.borrow": [error, 1] } : {}
		, "ticket.identity": true
		, "ticket.expired": [error, 4]
		, "ticket.retained": "42"
	};
};

const run = (root, route, name, audit) => {
	const args = [runner, root, route, name, ...audit ? ["--audit"] : []];
	const task = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 360_000 });
	if(task.error) throw task.error;
	assert.equal(task.status, 0, task.stderr);
	return JSON.parse(task.stdout);
};

const inventory = await collectChecks(roots.map((root, index) => {
	const name = packages[Math.floor(index / 2)];
	const route = index % 2 ? "reviewed" : "ordinary";
	return [[profile, route, name].join("/"), async () => {
		const url = new URL((wasm ? "php-wasm-" : "php-") + name + "-evidence.json", import.meta.url);
		const prior = JSON.parse(await readFile(url, "utf8")).find(row => row.route === route);
		assert.ok(prior);
		const report = run(root, route, name, true);
		const issues = [], observed = [], controls = expected(name, route === "reviewed");
		const check = (label, rows) => {
			const result = runtimeInventory(controls, rows);
			issues.push(...result.issues.map(message => label + ": " + message));
			observed.push(...rows.map(([key, value]) => [label + "/" + key, value]));
		};
		const hashes = {};
		if(wasm)
		{
			check("all-contexts", report.observation.observed);
			Object.assign(hashes, report.sources);
			const original = run(root, route, name, false);
			assert.deepEqual(original, prior);
			assert.deepEqual({ ...report, sources: original.sources, observation: original.observation }, original);
		}
		else
		{
			for(const call of report.calls)
			{
				const mode = call.strict ? "strict" : "weak";
				check(mode, call.audit.observed);
				hashes[mode] = call.audit.probeSha256;
				delete call.audit;
			}
			assert.deepEqual(report, prior);
		}
		return {
			issues, observed, hashes, receiptSha256: report.receiptSha256
			, apiSha256: report.apiSha256
			, ...wasm ? { contexts: report.calls } : {}
		};
	}];
}));
if(inventory.issues.length)
{
	console.error(inventory.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(inventory.results, null, 2));
