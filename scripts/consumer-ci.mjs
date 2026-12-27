#!/usr/bin/env node
/**
 * Runs the consumer CI command-line workflow.
 *
 * @file
 */


import { spawnSync } from "node:child_process";
import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { captureBaseline, families, joinBaselines, profileEvidence } from "./lib/consumer-baselines.mjs";
import { dirname, join, resolve } from "node:path";

import {
	consumerSummaryMarkdown,
	evaluateConsumerResults,
	readConsumerSupport,
	validateConsumerResult,
} from "../src/adoption/consumer-support.mjs";

const [command, ...argv] = process.argv.slice(2);
const options = new Map();
for(let index = 0; index < argv.length; index += 2)
{
	const flag = argv[index];
	const value = argv[index + 1];
	if(!flag?.startsWith("--") || value === undefined) throw new Error(`invalid option ${flag ?? ""}`);
	options.set(flag, value);
}
const contract = await readConsumerSupport(options.get("--matrix"));

const bool = (name, fallback = null) => {
	const value = options.get(name);
	if(value === undefined) return fallback;
	if(value === "true") return true;
	if(value === "false") return false;
	throw new Error(`${name} must be true or false`);
};

const writeJson = async (path, value) => {
	const destination = resolve(path);
	await mkdir(dirname(destination), { recursive: true });
	await writeFile(destination, `${JSON.stringify(value, null, 2)}\n`);
};

const { LEAN_BRIDGE_CI_FAMILY: family, LEAN_BRIDGE_CI_PROFILE: profile } = process.env;
if(command === "baseline")
{
	if(!Object.hasOwn(families, family) || !Object.hasOwn(families[family].profiles, profile))
		throw new Error("Unknown consumer baseline profile");
	if(profile === families[family].owner || process.env.LEAN_BRIDGE_CI_FOCUSED === "true")
	{
		const result = spawnSync("npm", ["run", "test:consumer:" + family], { stdio: "inherit" });
		if(result.error) throw result.error;
		if(result.status !== 0) throw new Error("Consumer baseline failed: " + (result.signal ?? result.status));
		await captureBaseline(family, profile);
	}
	else process.stdout.write("Baseline measured by " + families[family].owner + "; required at support summary.\n");
} else if(command === "validate")
{
	process.stdout.write(`Consumer support contract ${contract.contractVersion} covers ${contract.consumers.length} targets.\n`);
} else if(command === "record")
{
	const id = options.get("--consumer");
	const output = options.get("--output");
	if(!id || !output) throw new Error("record requires --consumer and --output");
	const declared = contract.consumers.find(item => item.id === id);
	if(!declared) throw new Error(`unknown consumer ${id}`);
	let performance = null;
	const performancePath = options.get("--performance");
	if(performancePath && !family)
	{
		try
		{
			performance = JSON.parse(await readFile(resolve(performancePath), "utf8"));
		} catch(error)
		{
			if(error.code !== "ENOENT" || (options.get("--test-result") ?? "passed") === "passed") throw error;
		}
	}
	const result = {
		schemaVersion: 2
		, consumer: id
		, declaredState: declared.state
		, testResult: options.get("--test-result") ?? "passed"
		, packageInstallation: bool("--package-installation", declared.packageInstallation)
		, realLeanExecution: bool("--real-lean-execution", declared.realLeanExecution)
		, performance
		, blocker: declared.blocker
		, command: options.get("--command") ?? declared.testCommand
	};
	if(!family) validateConsumerResult(result, contract, { allowFailed: true });
	const record = family ? await profileEvidence(result, contract) : result;
	await writeJson(output, record);
	process.stdout.write(`${id}: ${(record.checks ?? record).testResult}\n`);
} else if(command === "summary")
{
	const root = resolve(options.get("--results") ?? "build/consumer-ci/results");
	const paths = [];
	const visit = async directory => {
		for(const entry of await readdir(directory, { withFileTypes: true }))
		{
			const path = join(directory, entry.name);
			if(entry.isDirectory()) await visit(path);
			else if(entry.isFile() && entry.name.endsWith(".json")) paths.push(path);
		}
	};
	const workflow = options.get("--workflow");
	const matrix = workflow && await import("./lib/consumer-matrix-report.mjs");
	let report;
	try
	{
		await visit(root);
		const records = await Promise.all(paths.sort().map(path => readFile(path, "utf8").then(JSON.parse)));
		const results = options.get("--baselines") === "shared" ? joinBaselines(records, contract) : records;
		report = matrix ? matrix.workflowObservations(contract, results, paths, root, process.env.GITHUB_SHA)
			: evaluateConsumerResults({ contract, results });
	}
	catch(error)
	{
		if(!matrix) throw error;
		report = {
			schemaVersion: 2
			, contractVersion: contract.contractVersion
			, result: "failed"
			, consumers: []
			, validationError: error.code ?? "invalid-consumer-observations"
		};
	}
	let details = "";
	if(workflow)
	{
		const inventory = JSON.parse(await readFile(new URL("../docs/type-surface.v1.json", import.meta.url), "utf8"));
		report = matrix.aggregateConsumerMatrix(report, await readFile(workflow, "utf8"),
			process.env.LEAN_BRIDGE_CONSUMER_NEEDS, process.env.GITHUB_SHA, inventory);
		details = matrix.matrixMarkdown(report);
	}
	const output = options.get("--output") ?? "build/consumer-ci/report.json";
	await writeJson(output, report);
	const markdown = consumerSummaryMarkdown(report) + details;
	const summary = options.get("--summary") ?? process.env.GITHUB_STEP_SUMMARY;
	if(summary) await appendFile(resolve(summary), markdown);
	process.stdout.write(markdown);
	if(report.result !== "passed") process.exitCode = 1;
} else
{
	throw new Error("Usage: consumer-ci.mjs baseline|validate|record|summary [options]");
}
