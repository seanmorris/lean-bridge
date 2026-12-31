/** @file Recover the verified source plans and their actual graph converters. */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { checkPackage, planPackage } from "../../m3/gate.mjs";
import { independentReview } from "../../m3/review.mjs";
import { generateCopiedRustGraphConversions } from "../../../../src/backends/rust/copied-graph-conversions.mjs";
import { generateCopiedCppGraphConversions } from "../../../../src/backends/cpp/copied-graph-conversions.mjs";
import { boostSources } from "../../../../src/backends/cpp/boost.mjs";

const [work, route, dest] = process.argv.slice(2);
const local = name => readFileSync(join(import.meta.dirname, name), "utf8");
const read = name => readFileSync(join(work, name));
const load = name => JSON.parse(read(name));
const compiler = { bytes: read("compiler.json"), inputs: load("inputs.json") };
const receipts = JSON.parse(local("../../m3/evidence/receipts.json"));
const save = (name, data) => {
	const path = join(dest, name);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, data);
};
const metadata = load("c/package/metadata/table.json");
const { methods } = load("component.json");
const plans = {};
const copies = names => names.filter(op => op.name.startsWith("probe_"));
for(const profile of ["c", "cpp", "rust"])
{
	const rust = profile === "rust";
	const selection = rust ? "echoBox" : "default";
	const overrides = rust ? JSON.parse(local("../../m3/echoBox.json")) : [];
	const request = { route, profile };
	if(route === "reviewed") request.review = encode(independentReview(), overrides);
	const saved = receipts.find(r => r.selection === selection && r[route].plan.generator.id === profile);
	const bytes = await checkPackage(compiler, request, { overrides }, canonical(saved[route]));
	const { surface } = planPackage(compiler, request, { overrides });
	plans[profile] = { selection, sha256: digest(bytes) };
	save("metadata/" + profile + ".json", bytes);
	if(profile === "c") continue;
	const graph = (rust ? generateCopiedRustGraphConversions : generateCopiedCppGraphConversions)(surface);
	assert.equal(digest(rust ? graph.valuesSource : graph.valuesHeader), Object.values(saved[route].outputs)[0]);
	assert.equal(copies(graph.layout.roots).length, 26);
	const ops = graph.layout.roots.map(root => {
		const name = root.name.slice(6);
		const native = name === "echo_box" ? "box" : name;
		return { name, native, parameters: root.parameters, result: root.result };
	});
	if(rust)
	{
		save("rust/src/lib.rs", graph.valuesSource);
		save("rust/src/graph.rs", graph.source);
	}
	else
	{
		save("include/probe-values.hpp", graph.valuesHeader);
		save("include/probe-graph.hpp", graph.header);
		for(const [name, content] of Object.entries(boostSources())) save(name, content);
	}
	writeFileSync(join(work, profile + ".model"), JSON.stringify({ ops, graph, methods, metadata }));
}
save("metadata/plan.json", canonical({ plans, route, methods, metadata }));
