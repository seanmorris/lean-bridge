/** @file Compare the two installed YAML bundles with their native fixtures in all three engines. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkLab } from "../../site-smgen/check-labs.mjs";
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
// The worker resolves the shared package relative to its published location.
const root = await mkdtemp(join(tmpdir(), "yaml-lab-"));
let server;
try
{
	await cp("site-smgen/constraints/bundle", join(root, "assets/constraints"), { recursive: true });
	for(const name of ["engine", "runtime", "samples", "view", "workbench", "worker"])
		await cp(`demos/lean-yaml/${name}.mjs`, join(root, "lean-yaml", name + ".mjs"));
	server = await startSiteServer({ root, base: "/yaml/" });
	await compare(server.url);
}
finally
{
	await server?.close();
	await rm(root, { recursive: true, force: true });
}

/**
 * Check the installed modules and the same editor interactions as the published site.
 *
 * @param base URL prefix for the staged site.
 */
async function compare(base)
{
	const failures = [];
	for(const engine of [chromium, firefox, webkit])
	{
		let browser;
		try
		{
			browser = await engine.launch();
			const open = async () => {
				const page = await browser.newPage();
				const url = base + "index.html";
				await page.route(url, route => route.fulfill({ contentType: "text/html", body: "<title>YAML</title>" }));
				await page.goto(url);
				return page;
			};
			const demo = await open();
			const values = await demo.evaluate(async documents => {
				const api = await import("./assets/constraints/lean-yaml/runtime/lean-yaml.mjs");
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
				(await import("./assets/constraints/lean-yaml-pilot/runtime/lean-yaml-pilot.mjs")).normalize(value), input);
			for(const [index, input] of inputs.entries())
			{
				const [tag, value] = guide[index];
				assert.deepEqual(await normalize(input), { [tag]: value }, input);
			}
			await checkKeys(normalize);
			const lab = await open();
			await lab.evaluate(async () => {
				const { mount } = await import("./lean-yaml/workbench.mjs");
				const { document } = globalThis;
				const host = document.createElement("div");
				host.className = "lab-host";
				document.body.append(host);
				await mount(host, busy => { host.dataset.running = String(busy); }, new AbortController().signal);
			});
			await checkLab(lab, "lean-yaml");
			console.log(engine.name(), browser.version(), values.length * 3, "demo results,", guide.length, "controls, mapping keys and workbench passed");
		}
		catch(error)
		{ failures.push(new Error(engine.name() + " failed", { cause: error })); }
		finally
		{ await browser?.close(); }
	}
	if(failures.length) throw new AggregateError(failures, "Browser parity failed");
}
