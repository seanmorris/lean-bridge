/** @file Select diagnostics without changing the automatic CI partition. */
import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { families } from "./lib/consumer-baselines.mjs";

export const lanes = {
	"native-consumers": Object.keys(families.native.profiles)
	, "managed-consumers": Object.keys(families.managed.profiles)
	, "node-consumers": ["node"]
	, "browser-consumer": ["browser"]
	, "php-consumers": ["php-native"]
	, "php-wasm-consumers": ["php-wasm"]
	, "wasi-consumer": ["wit-wasi"]
	, documentation: ["documentation"]
};
export const shards = Array.from({ length: 12 }, (_, index) => index + 1);

// Leave the full list visible in the workflow. GitHub applies include after
// exclude, so the native consumer labels must also be limited to the selection.
/**
 * Select the jobs to exclude, independently of the source branch.
 *
 * @param kind - Core or consumer workflow.
 * @param event - Actions trigger.
 * @param input - Optional manual diagnostic choice.
 * @param split - Opt in to the measured native split on manual runs.
 */
export function selection(kind, event, input, split = false)
{
	const value = event === "workflow_dispatch" ? input || "full" : "full";
	const accepted = kind === "core" ? shards.map(String) : Object.values(lanes).flat();
	if(!["core", "consumer"].includes(kind) || (value !== "full" && !accepted.includes(value)))
		throw new Error("Unknown CI selection: " + value);
	const full = value === "full";
	if(kind === "core") return { exclude: shards.filter(n => !full && String(n) !== value).map(shard => ({ shard })) };
	const outputs = {};
	for(const [name, family] of Object.entries(families))
	{
		const profiles = Object.keys(family.profiles);
		outputs[name] = profiles.filter(id => !full && id !== value).map(profile => ({ profile }));
	}
	outputs.labels = Object.entries(families.native.profiles)
		.filter(([id]) => full || id === value)
		.map(([profile, consumers]) => ({ profile, consumers: consumers.join(" ") }));
	if(split && event === "workflow_dispatch")
	{
		assert.ok(full || ["python", "c-family"].includes(value), "Select Python, C/C++ or the full matrix for a split");
		// The extra part conflicts with the original part axis, so GitHub
		// appends a new job instead of changing the original combination.
		for(const { profile } of [...outputs.labels])
			if(profile !== "rust") outputs.labels.push({ profile, part: "extra" });
	}
	return outputs;
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
{
	const { GITHUB_OUTPUT, GITHUB_EVENT_NAME, CI_SELECTION, CI_GMP, CI_PAIR, CI_SPLIT } = process.env;
	if(GITHUB_EVENT_NAME === "workflow_dispatch" && process.argv[2] === "consumer")
	{
		assert.ok(CI_GMP !== "true" || CI_SELECTION === "ruby", "GMP trials require a Ruby diagnostic");
		assert.ok(CI_PAIR !== "true" || (CI_SELECTION === "python" && CI_SPLIT !== "true"),
			"Measure Python pairing separately from sharding");
	}
	const outputs = selection(process.argv[2], GITHUB_EVENT_NAME, CI_SELECTION, CI_SPLIT === "true");
	for(const [name, values] of Object.entries(outputs))
		await appendFile(GITHUB_OUTPUT, name + "=" + JSON.stringify(values) + "\n");
}
