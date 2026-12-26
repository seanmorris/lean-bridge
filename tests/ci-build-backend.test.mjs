/**
 * CI says where test packages build. Steps that compile with the host tools they install
 * declare LEAN_BRIDGE_BUILD_BACKEND=host in their own env; no workflow or job declares a
 * backend for everything it runs. The test-only declared-backend requirement appears only next
 * to a declared backend, and only on the steps listed here.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const backend = "LEAN_BRIDGE_BUILD_BACKEND";
const requirement = "LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND";

/**
 * Read the backend settings of one workflow from its text. Workflows here use two-space
 * indentation: jobs at 2, job keys at 4, steps at 6, step keys at 8, and step env keys at 10.
 *
 * @param source - Workflow text.
 */
export const workflowBackendSettings = source => {
	const lines = source.split("\n"), workflowEnv = [], jobEnv = [], steps = [];
	let section = null, job = null, step = null, block = null;
	for(const line of lines)
	{
		const jobMatch = /^ {2}([A-Za-z0-9_-]+):\s*$/u.exec(line), stepMatch = /^ {6}- (.*)$/u.exec(line);
		const name = /^ {8}name:\s*(.*)$/u.exec(line);
		if(/^\S/u.test(line))
		{
			section = line.replace(/:.*$/u, "");
			job = null;
			step = null;
			block = null;
		}
		else if(section === "env" && /^ {2}\S/u.test(line))
			workflowEnv.push(line.trim());
		else if(section !== "jobs")
			continue;
		else if(jobMatch)
		{
			job = jobMatch[1];
			step = null;
			block = null;
		}
		else if(/^ {4}env:\s*$/u.test(line))
		{
			block = "job";
			step = null;
		}
		else if(/^ {4}\S/u.test(line))
		{
			block = null;
			if(!/^ {4}steps:/u.test(line)) step = null;
		}
		else if(block === "job" && /^ {6}\S/u.test(line))
			jobEnv.push({ job, setting: line.trim() });
		else if(stepMatch)
		{
			step = { job, name: null, env: [], run: [] };
			steps.push(step);
			const first = /^name:\s*(.*)$/u.exec(stepMatch[1]);
			step.name = first ? first[1].trim() : null;
			block = /^env:\s*$/u.test(stepMatch[1]) ? "step" : null;
		}
		else if(!step)
			continue;
		else if(name)
		{
			step.name = name[1].trim();
			block = null;
		}
		else if(/^ {8}env:\s*$/u.test(line))
			block = "step";
		else if(/^ {8}\S/u.test(line))
			block = /^ {8}run:/u.test(line) ? "run" : null;
		else if(block === "step" && /^ {10}\S/u.test(line))
			step.env.push(line.trim());
		else if(block === "run")
			step.run.push(line);
	}
	const named = (list, key) => list.some(setting => setting.startsWith(`${key}:`) || setting.includes(`${key}=`));
	return {
		workflow: { backend: named(workflowEnv, backend), requirement: named(workflowEnv, requirement) }
		, jobs: jobEnv.filter(item => named([item.setting], backend) || named([item.setting], requirement))
		, steps: steps.map(item => ({
			job: item.job
			, name: item.name
			, backend: item.env.find(setting => setting.startsWith(`${backend}:`))?.replace(/^[^:]+:\s*/u, "").replaceAll("\"", "") ?? null
			, requirement: item.env.includes(`${requirement}: "1"`)
			, exported: item.run.some(line => new RegExp(`\\b(?:export\\s+)?(?:${backend}|${requirement})=`, "u").test(line))
		}))
	};
};

// Each step that compiles with host tools on purpose, and whether it also requires every build
// inside it to name a backend. Steps without the requirement run refusal tests that build from
// deliberately empty environments.
const hostSteps = [
	[".github/workflows/consumer-matrix.yml", "owned-javascript-wasm", "Exercise application-owned record fields in five installed npm clients", true]
	, [".github/workflows/consumer-matrix.yml", "owned-javascript-wasm", "Build and install owned npm packages through the standalone CLI", true]
	, [".github/workflows/consumer-matrix.yml", "owned-javascript-wasm", "Verify owner-anchored JavaScript results", true]
	, [".github/workflows/consumer-matrix.yml", "owned-javascript-receivers", "Verify JavaScript receiver packages", true]
	, [".github/workflows/consumer-matrix.yml", "owned-dotnet-callback-results", "Verify .NET callback-result lifetimes", true]
	, [".github/workflows/consumer-matrix.yml", "owned-perl-callback-results", "Verify Perl callback-result lifetimes and installed consumers", true]
	, [".github/workflows/consumer-matrix.yml", "owned-perl-callback-results", "Exercise application-owned record fields in four installed Perl ABIs", true]
	, [".github/workflows/consumer-matrix.yml", "owned-jvm-callback-results", "Verify JVM callback-result lifetimes and installed consumers", true]
	, [".github/workflows/consumer-matrix.yml", "owned-ruby-callback-results", "Verify Ruby callback-result lifetimes", true]
	, [".github/workflows/consumer-matrix.yml", "owned-python-callback-results", "Verify Python callback-result lifetimes", true]
	, [".github/workflows/consumer-matrix.yml", "owned-rust-callback-results", "Verify Rust callback-result lifetimes", true]
	, [".github/workflows/consumer-matrix.yml", "owned-cpp-callback-results", "Verify C++ callback-result lifetimes", true]
	, [".github/workflows/consumer-matrix.yml", "owned-callback-results", "Verify callback-result lifetimes", true]
	, [".github/workflows/consumer-matrix.yml", "owned-php-callback-results", "Build and install all six native Composer package configurations", true]
	, [".github/workflows/consumer-matrix.yml", "php-wasm-receivers", "Verify PHP-Wasm receivers and installed npm and Composer packages", true]
	, [".github/workflows/consumer-matrix.yml", "php-wasm-callback-results", "Verify callback-result owners and installed packages", true]
	, [".github/workflows/consumer-matrix.yml", "php-consumers", "Build ordinary PHP packages and execute relocated Composer installations", true]
	, [".github/workflows/consumer-matrix.yml", "php-consumers", "Compare weak and strict installed Composer callers with fresh Lean", false]
	, [".github/workflows/consumer-matrix.yml", "php-wasm-consumers", "Compile ordinary Lean APIs and execute installed PHP-Wasm packages", false]
	, [".github/workflows/consumer-matrix.yml", "php-wasm-consumers", "Execute owned PHP-Wasm values and installed CLI releases", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Exercise installed Lean tasks and pull streams through C11", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Exercise installed Lean tasks and pull streams through C++20", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Exercise exact integer task and stream releases in C and C++", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Exercise resource identity across installed task components and synchronous C errors", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Compare installed Python corpus packages with fresh Lean results", false]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Exercise installed Rust tasks, pull streams, and host-object records offline", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Compare isolated Cargo corpus consumers with fresh Lean", false]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Install and exercise compiled Lean host objects and asyncio tasks", true]
	, [".github/workflows/consumer-matrix.yml", "native-consumers", "Verify installed Python worker bindings and host-object record fields", true]
	, [".github/workflows/consumer-matrix.yml", "managed-consumers", "Compile ordinary Lean APIs and install relocated NuGet releases", true]
	, [".github/workflows/consumer-matrix.yml", "managed-consumers", "Compare installed NuGet corpus packages with fresh Lean results", false]
	, [".github/workflows/consumer-matrix.yml", "managed-consumers", "Compile ordinary Lean APIs and install Maven packages in Java and Kotlin", true]
	, [".github/workflows/consumer-matrix.yml", "managed-consumers", "Compare isolated Java and Kotlin corpus consumers with fresh Lean", false]
	, [".github/workflows/consumer-matrix.yml", "managed-consumers", "Verify installed Ruby worker bindings and host-object record fields", true]
	, [".github/workflows/consumer-matrix.yml", "managed-consumers", "Compare installed Ruby corpus packages with fresh Lean results", false]
	, [".github/workflows/consumer-matrix.yml", "owned-dotnet-values", "Verify owned NuGet values, transfers, borrows, and receivers", false]
	, [".github/workflows/consumer-matrix.yml", "wasi-consumer", "Compile ordinary Lean APIs and consume relocated WIT packages", true]
	, [".github/workflows/consumer-matrix.yml", "wasi-consumer", "Execute recursive WIT callbacks and owned closures", true]
	, [".github/workflows/consumer-matrix.yml", "wasi-consumer", "Record WIT and WASI observations", false]
	, [".github/workflows/owned-checked-record-managed.yml", "managed", "Execute source-free managed acceptance", true]
	, [".github/workflows/owned-checked-record-npm-browser.yml", "owned-javascript-wasm", "Exercise application-owned record fields in five installed npm clients", true]
	, [".github/workflows/owned-checked-record-npm-browser.yml", "owned-javascript-wasm", "Build and install owned npm packages through the standalone CLI", true]
	, [".github/workflows/owned-checked-record-npm-browser.yml", "owned-javascript-wasm", "Verify owner-anchored JavaScript results", true]
	, [".github/workflows/owned-checked-record-php-wasm.yml", "owned-checked-record-php-wasm", "Require ordinary and reviewed full and result-only packages", true]
	, [".github/workflows/owned-subtype-languages.yml", "owned-subtype-languages", "Execute source-free language acceptance", true]
	, [".github/workflows/owned-subtype-perl.yml", "owned-subtype-perl", "Execute source-free CPAN acceptance", true]
	, [".github/workflows/owned-subtype-php-wasm.yml", "owned-subtype-php-wasm", "Require ordinary and reviewed source-free installed packages", true]
	, [".github/workflows/owned-subtype-remaining.yml", "owned-subtype-remaining", "Require both author routes and relocated installed consumers", true]
	, [".github/workflows/perl-consumer.yml", "perl", "Verify owned Perl values and installed CPAN archives", true]
];

test("the workflow reader finds backend settings at each level, and a whole-workflow setting is caught", () => {
	const sample = [
		"name: sample"
		, "env:"
		, `  ${backend}: host`
		, "jobs:"
		, "  first:"
		, "    env:"
		, `      ${requirement}: "1"`
		, "    steps:"
		, "      - name: Compile"
		, "        env:"
		, `          ${backend}: host`
		, `          ${requirement}: "1"`
		, "        run: |"
		, "          node --test tests/x.test.mjs"
		, "      - name: Exported"
		, "        run: |"
		, `          export ${backend}=docker`
		, "      - uses: actions/checkout@v4"
	].join("\n");
	const read = workflowBackendSettings(sample);
	assert.deepEqual(read.workflow, { backend: true, requirement: false });
	assert.deepEqual(read.jobs, [{ job: "first", setting: `${requirement}: "1"` }]);
	const rows = read.steps.map(item => [item.name, item.backend, item.requirement, item.exported]);
	assert.deepEqual(rows, [
		["Compile", "host", true, false]
		, ["Exported", null, false, true]
		, [null, null, false, false]
	]);
});

test("CI declares host per compiling step, never for a whole workflow or job", async () => {
	const directory = ".github/workflows";
	const found = [];
	for(const file of (await readdir(directory)).filter(name => name.endsWith(".yml")).sort())
	{
		const path = join(directory, file), read = workflowBackendSettings(await readFile(path, "utf8"));
		assert.deepEqual(read.workflow, { backend: false, requirement: false }, `${path} must not choose a backend for every job`);
		assert.deepEqual(read.jobs, [], `${path} must not choose a backend for a whole job`);
		for(const step of read.steps)
		{
			// The requirement never stands alone: it checks builds the step already declared.
			if(step.requirement) assert.ok(step.backend, `${path} ${step.name}: the requirement needs a declared backend`);
			if(step.backend === "host") found.push([path, step.job, step.name, step.requirement]);
		}
	}
	assert.deepEqual(found, hostSteps);
});
