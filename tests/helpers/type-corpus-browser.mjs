/**
 * Real browser, React and dedicated-worker consumers of isolated npm releases.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile, readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { createDeterministicTarGz } from "../../src/release/deterministic-archive.mjs";
import { processBuildRunner } from "../../src/build/process-runner.mjs";
import { startSiteServer } from "../../site/serve.mjs";
import { corpusCases } from "../fixtures/type-corpus/cases.mjs";
import { corpusBrowserSelection, validateCorpusObservation } from "./type-corpus.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";
import { observeInstalledBrowserDiagnostics } from "./installed-browser-diagnostics.mjs";

const repository = resolve(import.meta.dirname, "../..");
const base = "/corpus/nested/";
const browserReadyTimeoutMs = 60_000;
const json = async path => JSON.parse(await readFile(path, "utf8"));

/**
 * Prepare exact locally locked framework archives, without registry access.
 *
 * @param root - Isolated consumer directory receiving the framework handoff.
 */
export const browserFrameworkArchives = async root => {
	const archives = [];
	for(const name of ["react", "react-dom", "scheduler"])
	{
		const directory = join(repository, "node_modules", name);
		const manifest = await json(join(directory, "package.json"));
		assert.equal(manifest.name, name);
		const bytes = await createDeterministicTarGz({ directory, archiveRoot: "package", sourceDateEpoch: 1 });
		const archive = `framework/${name}-${manifest.version}.tgz`;
		await saveLakeFile(root, archive, bytes);
		archives.push({ name, version: manifest.version, archive, sha256: sha256(bytes) });
	}
	return archives;
};

const ready = async page => {
	await page.locator('#result[data-status="ready"], #result[data-status="error"]').waitFor({ timeout: browserReadyTimeoutMs });
	assert.equal(await page.locator("#result").getAttribute("data-status"), "ready", await page.locator("#result").textContent());
};
// Each validated observation also names its engine, variant and phase; validators may ignore it.
const observation = async (page, browser, validate, identity) => {
	const result = { ...await page.evaluate(() => globalThis.corpusResult), hostVersion: browser.version() };
	validate(result, identity);
	return result;
};
const instrumentWorkers = page => page.addInitScript(() => {
	let created = 0, terminated = 0;
	const live = new Set();
	globalThis.Worker = new Proxy(globalThis.Worker, {
		construct: (target, args) => {
			const worker = Reflect.construct(target, args), terminate = worker.terminate.bind(worker);
			created++; live.add(worker);
			worker.terminate = () => { if(live.delete(worker)) terminated++; terminate(); };
			return worker;
		}
	});
	globalThis.corpusWorkers = () => ({ created, terminated, live: live.size });
});
const openPage = async (browser, url, intercept = undefined) => {
	const context = await browser.newContext({ serviceWorkers: "block" });
	const diagnostics = observeInstalledBrowserDiagnostics(context);
	const errors = [], foreignRequests = [], assets = [], pendingAssets = [];
	await context.route("**/*", async route => {
		if(!route.request().url().startsWith(url))
		{ foreignRequests.push(route.request().url()); await route.abort(); return; }
		if(intercept && route.request().url().endsWith(".wasm")) await intercept(route, diagnostics);
		else await route.continue();
	});
	context.on("response", response => {
		if(response.url().endsWith(".wasm") && response.status() === 200)
			pendingAssets.push(response.body().then(bytes => {
				assets.push({ path: new URL(response.url()).pathname
					, status: response.status(), mime: response.headers()["content-type"]
					, bytes: bytes.length, sha256: sha256(bytes) });
			}).catch(error => errors.push(error.message)));
	});
	const page = await context.newPage();
	// A click that remounts React can itself wait for synchronous WASM work.
	// Give each action the same finite budget as its resulting observation.
	page.setDefaultTimeout(browserReadyTimeoutMs);
	page.on("pageerror", error => errors.push(error.message));
	await instrumentWorkers(page);
	return { context, page, errors, foreignRequests, assets, pendingAssets, diagnostics };
};

const checkExecution = async ({ browser, engine, variant, url, profile, validate, installedAssets }) => {
	const at = phase => ({ engine, variant, phase });
	const state = await openPage(browser, url);
	const { page } = state;
	try
	{
		await page.goto(url);
		await ready(page);
		const first = await observation(page, browser, validate, at("first"));
		await Promise.all(state.pendingAssets);
		const initialRequests = state.assets.length;
		let lifecycle;
		if(profile === "browser-react")
		{
			for(let index = 0; index < 2; index++)
			{
				await page.locator("#toggle").click();
				assert.equal(await page.locator("#result").count(), 0);
				await page.locator("#toggle").click();
				await ready(page);
				assert.deepEqual(await observation(page, browser, validate, at(`remount-${index + 1}`)), first);
			}
			lifecycle = await page.evaluate(() => globalThis.corpusLifecycle);
			assert.deepEqual(lifecycle, variant === "strict"
				? { effects: 6, cleanups: 5, ignored: 3, commits: 3 }
				: { effects: 3, cleanups: 2, ignored: 0, commits: 3 });
		}
		else
		{
			const before = await page.locator("#result").textContent();
			await page.locator("#rerun").click();
			try
			{
				await page.waitForFunction(previous => document.querySelector("#result").textContent !== previous, before, { timeout: browserReadyTimeoutMs });
			}
			catch(cause)
			{ throw new Error(`${engine}/${profile}/${variant}: rerun did not produce a new result`, { cause }); }
			await ready(page);
			assert.deepEqual(await observation(page, browser, validate, at("rerun")), first);
			lifecycle = { rerun: true };
		}
		await Promise.all(state.pendingAssets);
		assert.equal(state.assets.length, initialRequests, "Reruns and React remounts must reuse the loaded module");
		if(profile === "browser-worker")
		{
			await page.locator("#stop").click();
			assert.deepEqual(await page.evaluate(() => globalThis.corpusWorkers()), { created: 1, terminated: 1, live: 0 });
			await page.locator("#rerun").click();
			await ready(page);
			assert.deepEqual(await observation(page, browser, validate, at("worker-restart")), first);
			await page.locator("#stop").click();
			lifecycle = await page.evaluate(() => globalThis.corpusWorkers());
			assert.deepEqual(lifecycle, { created: 2, terminated: 2, live: 0 });
		}
		await Promise.all(state.pendingAssets);
		assert.deepEqual(state.errors, []);
		assert.deepEqual(state.foreignRequests, []);
		assert.deepEqual([...new Set(state.assets.map(asset => asset.sha256))].sort(), installedAssets.map(asset => asset.sha256).sort());
		for(const asset of state.assets)
		{
			assert.ok(asset.path.startsWith(base));
			assert.match(asset.mime, /^application\/wasm/);
			assert.equal(asset.bytes, installedAssets.find(input => input.sha256 === asset.sha256)?.bytes);
		}
		return { engine, variant, observation: first, assets: state.assets, lifecycle };
	}
	finally
	{ await state.context.close(); state.diagnostics.assertClean(state.assets); }
};

// Resolve the exact runtime asset and diagnostic sites from the verified Vite deployment.
const failureSource = async (root, deployment, installedAssets, componentIntegrity) => {
	// Fin authenticates the component before importing the runtime. Select
	// the expected failure from the verified installation, never the error.
	const preflight = componentIntegrity !== undefined;
	const target = installedAssets[preflight ? 0 : 1];
	if(preflight) assert.equal(componentIntegrity, target.sha256);
	const assets = deployment.files.filter(file => file.path.endsWith(".wasm") && file.sha256 === target.sha256);
	assert.equal(assets.length, 1);
	if(preflight) return { wasm: assets[0].path, preflight };
	const wasm = assets[0].path, loaders = [];
	for(const file of deployment.files.filter(f => f.path.endsWith(".js")))
	{
		const bytes = await readFile(join(root, file.path));
		assert.equal(sha256(bytes), file.sha256);
		const source = bytes.toString();
		if(!source.includes(base + wasm) || !source.includes("wasm streaming compile failed:")) continue;
		const code = source.split("\n");
		const sites = [
			"wasm streaming compile failed:"
			, "falling back to ArrayBuffer instantiation"
			, "failed to asynchronously prepare wasm:"
			, "err(what);"
		];
		const lines = sites.map(fragment => {
			const matches = code.flatMap((line, i) => line.includes(fragment) ? [i] : []);
			assert.equal(matches.length, 1, fragment);
			return matches[0];
		});
		loaders.push({ wasm, loader: file.path, lines });
	}
	assert.equal(loaders.length, 1);
	return loaders[0];
};

const checkFailure = async (browser, url, validate, identity, source, worker) => {
	let failing = true;
	const deliveries = [];
	const state = await openPage(browser, url, (route, diagnostics) => {
		deliveries.push([new URL(route.request().url()).pathname, failing ? "injected-404" : "network"]);
		if(failing) diagnostics.expectMissingWasm(route.request().url());
		return failing ? route.fulfill({ status: 404, body: "Missing test WASM asset" }) : route.continue();
	});
	let phase = "injected failure";
	try
	{
		await state.page.goto(url);
		await state.page.locator('#result[data-status="error"]').waitFor();
		const dom = await state.page.locator("#result").textContent();
		assert.equal(await state.page.evaluate(() => globalThis.corpusResult), undefined);
		state.diagnostics.finishInjectedFailure({
			engine: identity.engine, worker, dom, lines: source.lines
			, wasm: new URL(source.wasm, url).href
			, preflight: source.preflight
			, loader: source.loader && new URL(source.loader, url).href
		});
		failing = false;
		phase = "reload after removing the injected failure";
		await state.page.reload();
		await ready(state.page);
		await observation(state.page, browser, validate, { ...identity, phase: "failure-recovery" });
		await Promise.all(state.pendingAssets);
		assert.deepEqual(state.errors, []);
		assert.deepEqual(state.foreignRequests, []);
		return true;
	}
	catch(cause)
	{
		// A wedged renderer must not block the error report. Preserve the original failing assertion.
		let timer;
		const dom = await Promise.race([
			state.page.evaluate(() => ({
				status: document.querySelector("#result")?.dataset.status ?? null
				, text: document.querySelector("#result")?.textContent?.slice(0,180) ?? null
				, lifecycle: globalThis.corpusLifecycle ?? null
			})).catch(error => ({ unavailable: error.message }))
			, new Promise(resolve => { timer = setTimeout(() => resolve({ unavailable: "renderer did not respond within 2s" }), 2_000); })
		]).finally(() => clearTimeout(timer));
		const detail = { phase, dom, deliveries: deliveries.slice(-12), assets: state.assets.map(a => [a.path, a.status]), errors: state.errors.slice(-6) };
		throw new Error("Installed browser failure/recovery: " + JSON.stringify(detail), { cause });
	}
	finally
	{ await state.context.close(); state.diagnostics.assertClean(state.assets); }
};

const checkPendingUnmount = async (browser, url, variant, validate, identity) => {
	let release;
	const held = new Promise(resolveHeld => { release = resolveHeld; });
	const state = await openPage(browser, url, async route => { await held; await route.continue().catch(() => {}); });
	try
	{
		const requested = state.page.waitForRequest(request => request.url().endsWith(".wasm"));
		await state.page.goto(url, { waitUntil: "domcontentloaded" });
		await requested;
		await state.page.locator("#toggle").click();
		assert.equal(await state.page.locator("#result").count(), 0);
		release();
		await state.page.waitForFunction(count => globalThis.corpusLifecycle.ignored === count, variant === "strict" ? 2 : 1);
		assert.equal(await state.page.evaluate(() => globalThis.corpusLifecycle.commits), 0);
		assert.equal(await state.page.evaluate(() => globalThis.corpusResult), undefined);
		await state.page.locator("#toggle").click();
		await ready(state.page);
		await observation(state.page, browser, validate, { ...identity, phase: "pending-unmount" });
		await Promise.all(state.pendingAssets);
		assert.deepEqual(state.errors, []);
		assert.deepEqual(state.foreignRequests, []);
		return true;
	}
	finally
	{ release(); await state.context.close(); state.diagnostics.assertClean(state.assets); }
};

/**
 * Bundle the installed API and exercise each requested browser without sources.
 *
 * @param options - Isolated installation and its independently computed oracle.
 * @param options.library - Catalog library.
 * @param options.profile - Browser execution context.
 * @param options.root - Private installed npm project.
 * @param options.oracle - Fresh Lean results.
 * @param options.framework - Exact framework archives, when React is selected.
 * @param options.environment - Compiler-free consumer environment.
 * @param [options.fixtureRepository] - Checkout supplying the original browser applications and locked build tool.
 * @param options.consumer - Optional package loader, an independent observation validator, which also receives each
 * observation's engine, variant and phase, and a hook run on the installation after bundling, before its removal.
 */
export const installedBrowserCorpus = async ({ library, profile, root, oracle, framework, environment, consumer, fixtureRepository = repository }) => {
	const fixtures = join(fixtureRepository, "tests/fixtures/type-corpus/consumers/browser");
	const validate = consumer?.validateObservation ?? (result => validateCorpusObservation(library, corpusCases(library), oracle, result));
	const packageSource = consumer?.packageSource ?? `import request from "./request.json";\nexport { request };\nexport const loadApi = () => import(${JSON.stringify(library.npmModule)});\n`;
	const requestedEngines = corpusBrowserSelection(process.env.LEAN_BRIDGE_TYPE_CORPUS_BROWSERS);
	const variants = profile === "browser-react" ? ["production", "strict"] : ["production"];
	const entry = { "browser-javascript": "plain", "browser-react": "react", "browser-worker": "worker-main" }[profile];
	for(const name of [entry, ...(profile === "browser-worker" ? ["worker"] : [])])
		await saveLakeFile(root, `${name}.mjs`, await readFile(join(fixtures, `${name}.mjs`)));
	await saveLakeFile(root, "package.mjs", packageSource);
	await saveLakeFile(root, "index.html", `<!doctype html><meta charset="utf-8"><title>Installed corpus</title><div id="root"><button id="rerun">Run again</button><button id="stop">Stop worker</button><pre id="result" data-status="loading"></pre></div><script type="module" src="./${entry}.mjs"></script>\n`);
	for(const item of framework) assert.equal((await json(join(root, "node_modules", item.name, "package.json"))).version, item.version);
	for(const name of [library.npmModule, "@lean-bridge/runtime"])
		assert.equal((await json(join(root, "node_modules", name, "package.json"))).exports["."].browser, "./index.mjs");
	const component = `node_modules/${library.npmModule}/internal/wasm`;
	const files = (await readdir(join(root, component))).filter(name => name.endsWith(".wasm"));
	assert.equal(files.length, 1);
	const installedAssets = [];
	for(const path of [`${component}/${files[0]}`, "node_modules/@lean-bridge/runtime/internal/main.wasm"])
	{
		const bytes = await readFile(join(root, path));
		installedAssets.push({ path, bytes: bytes.length, sha256: sha256(bytes) });
	}
	const deployments = [], failureSources = new Map();
	for(const variant of variants)
	{
		const output = await processBuildRunner.capture({ command: process.execPath
			, args: [join(fixtureRepository, "tests/helpers/type-corpus-browser-build.mjs"), root, variant]
			, cwd: root, env: environment, timeoutMs: 120_000 });
		const deployment = JSON.parse(output.stdout);
		assert.deepEqual(deployment.files.filter(file => file.path.endsWith(".wasm")).map(file => file.sha256).sort(), installedAssets.map(file => file.sha256).sort());
		failureSources.set(variant, await failureSource(join(root, `dist-${variant}`), deployment, installedAssets, consumer?.componentIntegrity));
		deployments.push(deployment);
	}
	// A consumer may inspect the installation once more, after bundling and before it is removed.
	await consumer?.beforeInstallRemoval?.(root, deployments);
	// Only the static deployments survive. No browser can fall back to the source
	// project, unpacked npm installation, bundler or a compiler.
	for(const name of await readdir(root)) if(!variants.some(variant => name === `dist-${variant}`)) await rm(join(root, name), { recursive: true, force: true });
	const executions = [];
	const engines = await import("playwright");
	for(const engine of requestedEngines)
	{
		const browser = await engines[engine].launch({ headless: true, ...(engine === "chromium" ? { args: ["--no-sandbox"] } : {}) });
		try
		{
			for(const variant of variants)
			{
				const server = await startSiteServer({ root: join(root, `dist-${variant}`), base });
				try
				{
					const execution = await checkExecution({ browser, engine, variant, url: server.url, profile, validate, installedAssets });
					execution.failedAssetRecovery = await checkFailure(browser, server.url, validate, { engine, variant }, failureSources.get(variant), profile === "browser-worker");
					if(profile === "browser-react") execution.pendingUnmount = await checkPendingUnmount(browser, server.url, variant, validate, { engine, variant });
					executions.push(execution);
				}
				catch(cause)
				{ throw new Error(`${engine}/${profile}/${variant}: installed browser execution failed: ${cause.message.slice(0, 1024)}`, { cause }); }
				finally
				{ await server.close(); }
			}
		}
		finally
		{ await browser.close(); }
	}
	return { observation: executions[0].observation
		, browser: { requestedEngines
			, installedAssets, framework, deployments, executions
			, installedSourcesRemoved: true, externalNetworkBlocked: true } };
};
