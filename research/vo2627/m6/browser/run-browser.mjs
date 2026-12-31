/**
 * Bundle only admitted client inputs. Browser binaries and the runner's
 * React, TypeScript, Vite and Playwright dependencies come from the host.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { hash } from "./selection.mjs";

const [route, location, destination, ...subset] = process.argv.slice(2);
const root = resolve(location);
const require = createRequire(resolve(process.env.TOOLS_ROOT || "/app", "package.json"));
const { build, preview } = await import(pathToFileURL(require.resolve("vite")));
const playwright = require("playwright");
const from = name => JSON.parse(readFileSync(join(root, name)));
const alias = Object.fromEntries(["react-dom/client", "react-dom", "react"].map(k => [k, require.resolve(k)]));
const config = {
	root, configFile: false, logLevel: "error", worker: { format: "es" }
	, build: { target: "esnext", minify: false }, resolve: { alias }
};
await build(config);
const server = await preview({ ...config, preview: { host: "127.0.0.1", port: 0 } });
try
{
	const url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
	const reports = [];
	for(const engine of subset.length ? subset : ["chromium", "firefox", "webkit"])
	{
		const options = engine === "webkit" && process.env.WEBKIT_BIN ? { executablePath: process.env.WEBKIT_BIN } : {};
		const browser = await playwright[engine].launch(options);
		try
		{
			const errors = [], workers = [];
			const page = await browser.newPage();
			page.on("pageerror", e => { errors.push(e.message); console.error(engine, e.message.slice(0, 200)); });
			page.on("console", m => { if(m.type() === "error") console.error(engine, m.text().slice(0, 145)); });
			page.on("worker", w => workers.push(w.url().split("/").pop()));
			await page.goto(url);
			await page.waitForFunction(() => typeof globalThis.qualify === "function", null, { timeout: 25000 });
			const observed = await page.evaluate(() => Promise.race([
				globalThis.qualify()
				, new Promise((_, reject) => setTimeout(() => reject(new Error("Client deadline")), 90000))
			]));
			assert.deepEqual(errors, []);
			for(const role of ["ticket", "yaml"])
			{
				const offer = from("node_modules/@vo/" + role + "-browser/receipt.json");
				assert.equal(observed.identities[role], offer.identity);
				assert.equal(hash(offer), from("installed.json").approvals[role]);
			}
			if(reports.length) assert.deepEqual(observed, reports[0].observed);
			reports.push({ engine, version: browser.version(), workers: workers.length, observed });
			console.log(route, engine, observed.checks.length, "checks", observed.rejected.length, "refusals", workers.length, "workers");
		}
		finally
		{ await browser.close(); }
	}
	writeFileSync(destination, JSON.stringify({ route, reports }, null, 2) + "\n");
}
finally
{ await server.close(); }
