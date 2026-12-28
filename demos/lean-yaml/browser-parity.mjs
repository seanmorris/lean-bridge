/** @file Compare the two installed YAML bundles with their native fixtures in all three engines. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, firefox, webkit } from "playwright";
import { checkKeys } from "../../integrations/l4yaml/check-keys.mjs";
import { scenarios } from "../../site-smgen/l4yaml/scenarios.mjs";
import { startSiteServer } from "../../site/serve.mjs";
import { text, typed } from "./oracle-results.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const samples = read("demos/lean-yaml/expected.json");
const inputs = [
	...read("integrations/l4yaml/cases.json").map(row => row[2])
	, ...scenarios.flatMap(scenario => scenario.variants.map(row => row[1]))
];
const guide = [...read("integrations/l4yaml/reference.json").expected, ...read("site-smgen/l4yaml/expected.json")];
assert.deepEqual([samples.length, inputs.length, guide.length], [24, 22, 22]);
const server = await startSiteServer({ root: resolve("site-smgen/constraints/bundle"), base: "/yaml/" });
const failures = [];
for(const engine of [chromium, firefox, webkit])
{
	let browser;
	try
	{
		browser = await engine.launch();
		const open = async () => {
			const page = await browser.newPage();
			const url = server.url + "index.html";
			await page.route(url, route => route.fulfill({ contentType: "text/html", body: "<title>YAML</title>" }));
			await page.goto(url);
			return page;
		};
		const demo = await open();
		const values = await demo.evaluate(async documents => {
			const api = await import("./lean-yaml/runtime/lean-yaml.mjs");
			return documents.map(input => [api.parse(input), api.normalize(input), api.canonical(input)]);
		}, samples.map(row => row.input));
		assert.equal(values.length, samples.length);
		for(const [index, [tree, normalized, canonical]] of values.entries())
		{
			const row = samples[index];
			assert.deepEqual(typed(tree), row.parse, row.input);
			assert.deepEqual(text(normalized), row.normalize, row.input);
			assert.deepEqual(text(canonical), row.canonical, row.input);
		}
		const pilot = await open();
		const normalize = input => pilot.evaluate(async value =>
			(await import("./lean-yaml-pilot/runtime/lean-yaml-pilot.mjs")).normalize(value), input);
		for(const [index, input] of inputs.entries())
		{
			const [tag, value] = guide[index];
			assert.deepEqual(await normalize(input), { [tag]: value }, input);
		}
		await checkKeys(normalize);
		console.log(engine.name(), browser.version(), values.length * 3, "demo results,", guide.length, "controls and all mapping keys passed");
	}
	catch(error)
	{ failures.push(new Error(engine.name() + " failed", { cause: error })); }
	finally
	{ await browser?.close(); }
}
await server.close();
if(failures.length) throw new AggregateError(failures, "Browser parity failed");
