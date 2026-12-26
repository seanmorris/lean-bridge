/**
 * Run the built YAML page at each limit in one browser engine, twelve times for each document, then
 * just past three limits. Prints the times the page itself reports.
 *
 * Run `npm run demos:site` first, then this file with chromium, firefox, or webkit as its argument.
 *
 * @file
 */
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium, firefox, webkit } from "playwright";
import { demos } from "../../site/registry.mjs";
import { startSiteServer } from "../../site/serve.mjs";
import { waitForWorkbench } from "../../site/workbench-readiness.mjs";

const engine = process.argv[2];
const type = { chromium, firefox, webkit }[engine];
assert.ok(type, "Use: node demos/lean-yaml/browser-limits.mjs chromium|firefox|webkit");
const demo = demos.find(item => item.slug === "lean-yaml");
const keys = count => Array.from({ length: count }, (_, i) => "k" + i + ": v\n").join("");
const nested = depth => "[".repeat(depth) + "]".repeat(depth) + "\n";
const mixed = levels => Array.from({ length: levels }, (_, i) => " ".repeat(2 * i) + "k:\n" + " ".repeat(2 * i) + "-\n").join("")
	+ " ".repeat(2 * levels) + "x\n";
const copies = count => "base: &b [1, 2, 3, 4, 5, 6, 7, 8]\nuses:\n" + "  - *b\n".repeat(count);
// The same documents demos/lean-yaml/test.mjs gives the package in Node.
const accepted = [
	["list of 2,046 items", "- a\n".repeat(2046)]
	, ["mapping of 1,023 keys", keys(1023)]
	, ["32 levels of flow lists", nested(32)]
	, ["16 mapping and list levels", mixed(16)]
	, ["226 aliases of a nine-value list", copies(226)]
	, ["one scalar, 262,144 bytes", "a: " + "x".repeat(262144 - 4) + "\n"]
	, ["comment lines, 262,144 bytes", ("# " + "c".repeat(61) + "\n").repeat(4096)]
];
const refused = [
	["list of 2,047 items", "- a\n".repeat(2047), "input has 4098 tokens; this package reads at most 4096"]
	, ["33 levels of flow lists", nested(33), "collections are nested more than 32 levels deep"]
	, ["227 aliases", copies(227), "the stream holds 2056 values once aliases are copied; this package builds at most 2048"]
];
for(const index of [5, 6]) assert.equal(Buffer.byteLength(accepted[index][1]), 262144);

const server = await startSiteServer({ root: resolve("build/github-pages"), base: "/lean-bridge/" });
const browser = await type.launch({ headless: true, args: engine === "chromium" ? ["--no-sandbox"] : [] });

/** Open the page in a new tab and wait for its first answer. */
const open = async () => {
	const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	await page.goto(server.url + demo.canonicalPage.slice(1));
	await waitForWorkbench(page, demo.slug);
	return { page, errors };
};

/**
 * Type one document into the page and wait for the page's own answer.
 *
 * @param page - Loaded page.
 * @param text - Document to type.
 */
const run = (page, text) => page.evaluate(async document => {
	const input = globalThis.document.querySelector("[data-input]");
	const bench = globalThis.document.querySelector("[data-kind]");
	bench.dataset.kind = "pending";
	input.value = document;
	input.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
	const started = globalThis.performance.now();
	while(bench.dataset.kind === "pending")
	{
		if(globalThis.performance.now() - started > 15000) return { kind: "timeout" };
		await new Promise(done => { globalThis.setTimeout(done, 20); });
	}
	return {
		kind: bench.dataset.kind
		, headline: globalThis.document.querySelector("[data-headline]").textContent
		, detail: bench.dataset.kind === "ok" ? "" : globalThis.document.querySelector("[data-view] pre")?.textContent ?? ""
	};
}, text);

const rows = [];
try
{
	for(const [name, text] of accepted)
	{
		// A new tab for each document: its first run starts in a worker that has parsed only the page's sample.
		const { page, errors } = await open();
		const times = [];
		for(let round = 0; round < 12; round++)
		{
			// The page skips a run whose text has not changed, so a one-line document goes between two runs.
			if(round > 0) assert.equal((await run(page, "a: 1\n")).kind, "ok", name + ", reset " + round);
			const outcome = await run(page, text);
			assert.equal(outcome.kind, "ok", engine + ": " + name + ", run " + (round + 1) + ": " + JSON.stringify(outcome).slice(0, 300));
			times.push(Number(/· ([\d.]+) ms$/u.exec(outcome.headline)[1]));
		}
		assert.deepEqual(errors, [], name);
		rows.push({ name, first: times[0], twelfth: times[11] });
		console.log(engine, "|", name, "| first", times[0], "ms | twelfth", times[11], "ms");
		await page.close();
	}
	const { page, errors } = await open();
	for(const [name, text, message] of refused)
	{
		const outcome = await run(page, text);
		assert.equal(outcome.kind, "error", name);
		assert.equal(outcome.detail, message, name);
		// The page stays usable after a refusal.
		assert.equal((await run(page, "a: 1\n")).kind, "ok", name);
		console.log(engine, "|", name, "| refused:", outcome.detail);
	}
	assert.deepEqual(errors, []);
	console.log(JSON.stringify({ engine, version: browser.version(), rows }));
}
finally
{
	await browser.close();
	await server.close();
}
