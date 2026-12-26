/** @file Exercise installed ESM browser entry points without remote assets. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright";
import { build } from "vite";
import { sha256 } from "../../../src/capsule/node.mjs";
import { workerAssets } from "./worker-build.mjs";

const root = resolve(process.argv[2]);
const read = async path => JSON.parse(await readFile(path, "utf8"));
const report = await read(join(root, "node-javascript.json"));
const profile = process.argv[3] ?? "javascript";
const entries = { javascript: "web-calls.mjs", react: "react.mjs", worker: "worker-page.mjs" };
assert.ok(Object.hasOwn(entries, profile));
const entry = new URL(entries[profile], import.meta.url);
const source = await readFile(entry);
let calls = source;
if(profile === "react")
{
	const [chunk] = await build({ configFile: false, logLevel: "error"
		, define: { "process.env.NODE_ENV": JSON.stringify("production") }
		, build: { write: false
			, lib: { entry: fileURLToPath(entry), formats: ["es"] }
		}
	});
	assert.equal(chunk.output.length, 1);
	calls = Buffer.from(chunk.output[0].code);
}
const runs = [], failures = [];
const workers = new Map();

/**
 * Serve only this client's installed modules at a local origin.
 *
 * @param page Fresh browser page.
 * @param item One verified installation.
 */
async function exercise(page, item)
{
	const { route, coordinate } = item;
	const name = coordinate.split("/").at(-1);
	const modules = join(root, route, name, "client/node_modules");
	if(profile === "worker" && !workers.has(modules))
		workers.set(modules, await workerAssets(join(modules, ".."), coordinate));
	const worker = workers.get(modules);
	assert.equal(sha256(await readFile(join(modules, coordinate, "checked.d.ts"))), item.checkedSha256);
	const imports = {};
	for(const pkg of [coordinate, "@lean-bridge/runtime"])
	{
		const manifest = await read(join(modules, pkg, "package.json"));
		assert.equal(manifest.name, pkg);
		if(pkg === coordinate) assert.equal(manifest.leanBridge.bindingIrSha256, item.bindingIrSha256);
		for(const key of pkg === coordinate ? [".", "./checked"] : ["."])
		{
			const entry = manifest.exports[key];
			const file = entry.browser ?? entry.import;
			imports[pkg + key.slice(1)] = new URL(file, "http://localhost/" + pkg + "/").pathname;
		}
	}
	const failed = [], wasm = new Set(), workerWasm = new Set();
	// Some browser engines fetch worker dependencies outside page routing.
	const server = createServer((request, response) => {
		const path = request.url.slice(1);
		if(!worker?.assets.has(path)) return response.writeHead(404).end();
		const binary = path.endsWith(".wasm");
		if(binary) workerWasm.add(path);
		response.setHeader("Content-Type", binary ? "application/wasm" : "text/javascript");
		response.end(worker.assets.get(path));
	});
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	const origin = "http://127.0.0.1:" + server.address().port;
	page.once("close", () => {
		server.close();
		server.closeAllConnections();
	});
	page.on("pageerror", error => failed.push(error.message));
	await page.context().route("**/*", async r => {
		const url = new URL(r.request().url()), path = url.pathname.slice(1);
		if(url.origin !== origin || path.split("/").includes(".."))
		{
			failed.push(url.href);
			return r.abort();
		}
		if(!path) return r.fulfill({ contentType: "text/html"
			, body: '<script type="importmap">' + JSON.stringify({ imports }) + "</script>" });
		if(path === "exercise.mjs") return r.fulfill({ contentType: "text/javascript", body: calls });
		if(worker?.assets.has(path)) return r.continue();
		if(!path.startsWith(coordinate + "/") && !path.startsWith("@lean-bridge/runtime/"))
		{
			failed.push(path);
			return r.abort();
		}
		const binary = path.endsWith(".wasm");
		if(binary) wasm.add(path);
		return r.fulfill({ contentType: binary ? "application/wasm" : "text/javascript"
			, body: await readFile(join(modules, path)) });
	});
	await page.goto(origin);
	const rejection = await page.evaluate(async pkg => {
		const { exercise } = await import("/exercise.mjs");
		const api = await import(pkg), checked = await import(pkg + "/checked");
		return exercise(pkg, api, checked);
	}, coordinate);
	assert.deepEqual(failed, []);
	if(worker) assert.equal(workerWasm.size, 2);
	assert.ok([...wasm].some(path => path.startsWith(coordinate + "/")));
	assert.ok([...wasm].some(path => path.startsWith("@lean-bridge/runtime/")));
	return { route, coordinate, componentSha256: item.componentSha256
		, ...item.gate ? { gate: item.gate } : {}
		, ...profile === "javascript" ? { rejection } : rejection
		, ...worker ? { workerSha256: worker.sourceSha256, workerModules: workerWasm.size } : {} };
}

const expected = ["intervals", "callbacksubtypes", "@owned/borrow", "@owned/transfer"];
assert.deepEqual(report.evidence.map(item => [item.route, item.coordinate]),
	["ordinary", "reviewed"].flatMap(route => expected.map(name => [route, name])));
for(const engine of [chromium, firefox, webkit])
{
	const browser = await engine.launch({ executablePath: engine.executablePath() });
	try
	{
		const clients = [];
		for(const item of report.evidence)
		{
			const page = await browser.newPage({ serviceWorkers: "block" });
			try
			{ clients.push(await exercise(page, item)); }
			catch(error)
			{
				console.error(engine.name(), item.route, item.coordinate, error.message);
				failures.push([engine.name(), item.route, item.coordinate]);
			}
			finally
			{ await page.close(); }
		}
		console.log(engine.name(), browser.version(), clients.length, "passed");
		runs.push({ engine: engine.name(), version: browser.version(), clients });
	}
	finally
	{ await browser.close(); }
}
assert.deepEqual(failures, []);
const evidence = { runtimeSha256: report.runtimeSha256, checksSha256: sha256(source), runs };
await writeFile(join(root, "browser-" + profile + ".json"), JSON.stringify(evidence, null, 2) + "\n");
