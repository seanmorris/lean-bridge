/**
 * Execute the published local-adapter example against the maintained Lean binary.
 *
 * @file
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { checkPages } from "../scripts/check-pages.mjs";
import { auditChecks } from "../site/audit-checks.mjs";
import manifest from "../demos/manifest.json" with { type: "json" };

test("the demo gallery uses the bounded current-documentation checkout", async () => {
	const [demos, consumers, packageDocument] = await Promise.all([
		readFile(new URL("../.github/workflows/demos-pages.yml", import.meta.url)
			, "utf8")
		, readFile(new URL("../.github/workflows/consumer-matrix.yml"
			, import.meta.url), "utf8")
		, readFile(new URL("../package.json", import.meta.url), "utf8")
			.then(JSON.parse)
	]);
	const sparse = source => /^ {2}LEAN_BRIDGE_DOCUMENTATION_SPARSE_CHECKOUT: \|\n(?<body>(?: {4}.*\n)+)/mu
		.exec(source)?.groups?.body;
	assert.ok(sparse(demos));
	for(const section of ["adoption", "guarantees", "l4yaml"])
		assert.ok(sparse(consumers).includes("    /integrations/" + section + "/\n"), "Missing documentation inputs for " + section);
	assert.match(sparse(consumers), /^ {4}\/site-smgen\/README\.md$/mu);
	const documentation = consumers.split("\n  documentation:\n")[1].split(/\n {2}\S/u)[0];
	assert.ok(documentation.includes("if: ${{ !cancelled() }}\n"
		+ "        run: node --test --test-concurrency=1 integrations/guarantees/consumers/*.test.mjs"));
	assert.equal(sparse(demos), sparse(consumers)
		.replace("/site-smgen/README.md", "/site-smgen/")
		.replace("    /demos/\n", "    /demos/\n    /integrations/vite/\n"));
	assert.match(demos, /git fetch --no-tags --filter=blob:none --unshallow origin "\$GITHUB_SHA"/u);
	assert.equal(packageDocument.scripts["demos:site"], "node site-smgen/build.mjs --pages");
	assert.equal(packageDocument.scripts["demos:verify"], "npm run build:demos && npm run demos:verify:artifacts");
	assert.ok(demos.includes("REUSE_DEMOS: ${{ steps.baseline.outputs.reuse }}"));
	assert.match(demos, /run: node scripts\/check-pages\.mjs\n +- name: Package the exact checked Pages inventory\n +run: npm run demos:archive/u);
	assert.doesNotMatch(demos, /check-benchmarks|demos:verify|continue-on-error/u);
	const budgets = await readFile(".github/workflows/demo-benchmarks.yml", "utf8");
	assert.match(budgets, /node demos\/check-benchmarks\.mjs/u);
	assert.doesNotMatch(budgets, /deploy-pages|continue-on-error/u);
	const checkout = demos.split("      - name: Check out the exact revision\n")[1]
		?.split("      - name:")[0];
	assert.match(checkout
		, /uses: actions\/checkout@v6\n {8}with:\n {10}fetch-depth: 1\n {10}filter: blob:none\n {10}persist-credentials: false\n {10}sparse-checkout: \$\{\{ env\.LEAN_BRIDGE_DOCUMENTATION_SPARSE_CHECKOUT \}\}\n {10}sparse-checkout-cone-mode: false\n/u);
	const cleanup = "Free hosted runner disk before bounded documentation checkout";
	assert.equal(demos.split(cleanup).length - 1, 1);
	assert.ok(demos.indexOf(cleanup)
		< demos.indexOf("Check out the exact revision"));
	assert.match(demos
		, /jobs:\n {2}build:\n {4}runs-on: ubuntu-24\.04\n {4}timeout-minutes: 45\n {4}env:\n {6}LEAN_BRIDGE_RETAINED_CONTRACTS: deferred/u);
	assert.match(packageDocument.scripts["test:docs"], /type-surface-docs\.test\.mjs/u);
	assert.doesNotMatch(packageDocument.scripts["test:docs:demo"]
		, /type-surface-docs\.test\.mjs/u);
	for(const path of [
		"documentation.test.mjs", "consumer-guide-docs.test.mjs"
		, "contributing-docs.test.mjs", "lean-author-documentation.test.mjs"
		, "component-consumer-docs.test.mjs"
		, "documentation-demo-api.test.mjs", "reference-documentation.test.mjs"
	]) assert.match(packageDocument.scripts["test:docs:demo"]
		, new RegExp(`tests/${path.replaceAll(".", "\\.")}`, "u"), path);
});

test("Pages inventories independent failures without running timing gates", async t => {
	t.mock.method(console, "error", () => {});
	t.mock.method(console, "log", () => {});
	for(const reuse of [false, true])
	{
		const commands = [];
		const run = async (command, env) => {
			commands.push(command.join(" "));
			if(command.includes("site:typecheck") || command.includes("demos/lean-dijkstra/build.sh")
				|| command.includes("site/browser-check.mjs") && env.SITE_BROWSERS === "firefox")
				throw new Error("deliberate failure");
		};
		const results = await checkPages({ reuse, run });
		assert.ok(commands.includes("npm --prefix integrations/vite test"));
		assert.ok(commands.some(command => command.includes("eslint site site-smgen demos integrations/vite")));
		assert.deepEqual(results.filter(row => row.status !== "passed").map(row => row.name),
			["site:typecheck", "Proof: lean-dijkstra", "Navigation: firefox"]);
		// Only first-party algorithms build proofs here. Exercise every shipped runtime.
		const builds = manifest.demos.map(({ slug }) => "bash demos/" + slug + "/build.sh" + (reuse ? " --proof-only" : ""));
		assert.deepEqual(commands.filter(command => command.startsWith("bash demos/")).sort(), builds.sort());
		const runtimes = [...manifest.demos, ...manifest.libraries].map(({ slug }) => "demos/" + slug + "/test.mjs");
		const tests = commands.filter(command => command.startsWith("node --test ")).flatMap(command => command.split(" "));
		assert.deepEqual(tests.filter(path => /^demos\/[^/]+\/test\.mjs$/u.test(path)).sort(), runtimes.sort());
		for(const script of ["site:test:prepared", "test:docs:demo", "test:docs:proof", "site:check"])
			assert.ok(commands.includes("npm run " + script));
		assert.ok(results.some(row => row.name === "Gallery: webkit" && row.status === "passed"));
		assert.ok(commands.includes("node site/tutte-browser-check.mjs"));
		assert.ok(!commands.some(command => /benchmark\.mjs|check-benchmarks|demos:verify|demos:archive/u.test(command)));
	}
});

test("missing site assembly blocks only checks requiring its files", async t => {
	t.mock.method(console, "error", () => {});
	t.mock.method(console, "log", () => {});
	const calls = [];
	const results = await checkPages({ run: async command => {
		calls.push(command);
		if(command.includes("demos:site")) throw new Error("unavailable site");
	} });
	assert.equal(calls.at(-2).at(-1), "demos:site");
	assert.deepEqual(calls.at(-1), ["git", "diff", "--exit-code", "--", "demos"]);
	assert.equal(results.filter(row => row.status === "failed").length, 1);
	assert.equal(results.find(row => row.name === "Demo runtimes").status, "passed");
	assert.equal(results.find(row => row.name === "Site inventory").status, "blocked");
});

test("browser audit records later checks after a failed demo", async t => {
	t.mock.method(console, "error", () => {});
	const report = { checks: [] };
	const audit = auditChecks(report);
	for(const name of ["first", "last"])
		await audit.check("webkit", name, async () => { throw new Error(name); });
	assert.deepEqual(report.checks.map(row => row.name), ["first", "last"]);
	assert.throws(() => audit.finish(), /webkit: first, webkit: last/u);
});

test("the documentation's unmodified API example returns the stated pairs", async () => {
	const markdown = await readFile(new URL("../docs/demo-api.md", import.meta.url), "utf8");
	const example = markdown.match(/```js\n([\s\S]*?)\n```/u)?.[1];
	assert.ok(example, "The recipe must contain an executable JavaScript example");
	const runtime = new URL("../demos/lean-sweep-and-prune/runtime.mjs", import.meta.url).href;
	const source = example.replace("'./demos/lean-sweep-and-prune/runtime.mjs'", JSON.stringify(runtime));
	assert.match(source, /finally\s*\{\s*solve\.dispose\(\)/u);
	const output = execFileSync(process.execPath, ["--input-type=module"], {
		input: source, encoding: "utf8", timeout: 30000
	});
	assert.match(output, /^\[ 0, 2 \]\n3\n$/u);
});
