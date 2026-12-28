/**
 * Structural tests for the assembled static GitHub Pages gallery.
 *
 * @file
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	attachBrowserBenchmark, measureAsyncBenchmark, measureSyncBenchmark
} from "./shared/browser-benchmark.mjs";
import { renderGalleryCard } from "./shared/gallery-card.mjs";
import { checkGalleryRuntime } from "./gallery-runtime.mjs";
import { checkCorpus } from "../site-smgen/check-search.mjs";
import { demos, docPages, prerenderPaths } from "../site/registry.mjs";
import { normalizeBase, withBase } from "../site/paths.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = resolve(repositoryRoot, "demos");
const siteRoot = resolve(repositoryRoot, "build/github-pages");

/**
 * Whether the gallery's proof checker has audited a demo. Every algorithm demo has an audit. A library
 * entry packages third-party Lean code and has one only when its folder carries the receipt.
 *
 * @param demo - Registry entry.
 */
const audited = async demo => !demo.library
	|| await access(resolve(sourceRoot, demo.slug, "runtime/proof-audit.json")).then(() => true, () => false);

const mockBenchmarkBrowser = context => {
	const elements = new Map();
	const frames = [];
	const waiting = [];
	const events = new Map();
	const observers = [];
	const makeElement = () => ({
		textContent: "unchanged", disabled: false, clientWidth: 620
		, addEventListener: () => undefined, setAttribute: () => undefined
		, replaceChildren: () => undefined, append: () => undefined
	});
	/** Keep automatic observation dormant until the test starts a run. */
	class ObserverMock
	{
		/**
		 * Leave visibility and resize callbacks under test control.
		 *
		 * @param callback Observer notification callback.
		 */
		constructor(callback) { this.callback = callback; observers.push(this); }
		/**
		 * Record the observed element.
		 *
		 * @param target Element whose visibility the test controls.
		 */
		observe(target) { this.target = target; }
		/** Release the inert observer. */
		disconnect() { return undefined; }
	}
	const replacements = {
		ResizeObserver: ObserverMock, IntersectionObserver: ObserverMock
		, document: { createElementNS: makeElement, hidden: false }
		, addEventListener: (name, listener) => events.set(name, listener)
		, requestAnimationFrame: callback => {
			frames.push(callback);
			waiting.shift()?.();
			return frames.length;
		}
	};
	const originals = new Map(Object.keys(replacements).map(name =>
		[name, Object.getOwnPropertyDescriptor(globalThis, name)]));
	context.after(() => {
		for(const [name, descriptor] of originals)
		{
			if(descriptor) Object.defineProperty(globalThis, name, descriptor);
			else Reflect.deleteProperty(globalThis, name);
		}
	});
	for(const [name, value] of Object.entries(replacements))
		Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
	const root = { querySelector: selector => {
		if(!elements.has(selector)) elements.set(selector, makeElement());
		return elements.get(selector);
	} };
	return {
		root, elements, events
		, enterView: () => {
			for(const observer of observers.filter(observer => observer.target === root))
				observer.callback([{ target: root, isIntersecting: true, intersectionRatio: 1 }]);
		}
		, waitForFrame: () => frames.length ? Promise.resolve() : new Promise(resolve => waiting.push(resolve))
		, releaseFrame: () => { assert.ok(frames.length > 0); frames.shift()(0); }
	};
};

const assertBenchmarkCancelled = browser => {
	assert.equal(browser.elements.get("[data-benchmark-progress]").textContent, "Canceled");
	assert.equal(browser.elements.get("[data-benchmark-summary]").textContent, "unchanged");
	assert.equal(browser.elements.get("[data-benchmark-lean]").textContent, "unchanged");
	assert.equal(browser.elements.get("[data-benchmark-run]").disabled, false);
	assert.equal(browser.elements.get("[data-benchmark-cancel]").disabled, true);
};

test("browser benchmark cancellation during a warmup frame prevents another sample", async context => {
	const browser = mockBenchmarkBrowser(context);
	const calls = [];
	let disposed = false;
	let summarized = false;
	const controller = attachBrowserBenchmark({
		root: browser.root, prepare: async () => undefined
		, warmupCount: 2, trialCount: 1
		, sample: (index, warmup) => {
			calls.push([index, warmup]);
			assert.equal(disposed, false, "a cancelled warmup must not touch disposed state");
			return { leanMs: 1, javascriptMs: 1 };
		}
		, summarize: () => { summarized = true; return "completed"; }
	});
	const running = controller.run();
	browser.enterView();
	await browser.waitForFrame();
	controller.cancel();
	disposed = true;
	browser.releaseFrame();
	await running;
	assert.deepEqual(calls, [[0, true]]);
	assert.equal(summarized, false);
	assertBenchmarkCancelled(browser);
});

test("browser benchmark cancellation while its last sample is pending preserves cancelled state", async context => {
	const browser = mockBenchmarkBrowser(context);
	let releaseSample;
	let announceSample;
	let summarized = false;
	const pending = new Promise(resolve => { releaseSample = resolve; });
	const started = new Promise(resolve => { announceSample = resolve; });
	const controller = attachBrowserBenchmark({
		root: browser.root, prepare: async () => undefined
		, warmupCount: 0, trialCount: 1
		, sample: () => { announceSample(); return pending; }
		, summarize: () => { summarized = true; return "completed"; }
	});
	const running = controller.run();
	browser.enterView();
	await started;
	controller.cancel();
	releaseSample({ leanMs: 1, javascriptMs: 1 });
	await running;
	assert.equal(summarized, false);
	assertBenchmarkCancelled(browser);
});

test("browser benchmark cancellation during its final measured frame prevents completion", async context => {
	const browser = mockBenchmarkBrowser(context);
	let calls = 0;
	let summarized = false;
	const controller = attachBrowserBenchmark({
		root: browser.root, prepare: async () => undefined
		, warmupCount: 0, trialCount: 2
		, sample: () => { calls++; return { leanMs: 1, javascriptMs: 1 }; }
		, summarize: () => { summarized = true; return "completed"; }
	});
	const running = controller.run();
	browser.enterView();
	await browser.waitForFrame();
	assert.equal(calls, 2);
	controller.cancel();
	browser.releaseFrame();
	await running;
	assert.equal(summarized, false);
	assertBenchmarkCancelled(browser);
});

test("adaptive browser timing produces finite per-operation samples", async () => {
	let synchronousCalls = 0;
	const synchronous = measureSyncBenchmark(() => { synchronousCalls += 1; return synchronousCalls; });
	let asynchronousCalls = 0;
	const asynchronous = await measureAsyncBenchmark(async () => {
		asynchronousCalls += 1;
		return asynchronousCalls;
	});
	assert.ok(Number.isFinite(synchronous.milliseconds) && synchronous.milliseconds > 0);
	assert.ok(Number.isFinite(asynchronous.milliseconds) && asynchronous.milliseconds > 0);
	assert.ok(synchronousCalls > 1);
	assert.ok(asynchronousCalls > 1);
});

test("browser benchmark rejects invalid timing samples without rendering NaN", async context => {
	const browser = mockBenchmarkBrowser(context);
	const originalError = console.error;
	console.error = () => undefined;
	context.after(() => { console.error = originalError; });
	for(const leanMs of [Number.NaN, Number.POSITIVE_INFINITY, -1])
	{
		const controller = attachBrowserBenchmark({
			root: browser.root, prepare: async () => undefined
			, warmupCount: 0, trialCount: 1
			, sample: () => ({ leanMs, javascriptMs: 1 })
			, summarize: () => { throw new Error("Invalid samples must not be summarized"); }
		});
		const running = controller.run();
		browser.enterView();
		await running;
		assert.equal(browser.elements.get("[data-benchmark-progress]").textContent, "Benchmark failed");
		assert.match(browser.elements.get("[data-benchmark-summary]").textContent, /finite, nonnegative/u);
		assert.equal(browser.elements.get("[data-benchmark-lean]").textContent, "unchanged");
	}
});

test("benchmark reruns share preparation and pagehide invalidates the old lifetime", async context => {
	const browser = mockBenchmarkBrowser(context);
	const releases = [];
	let preparations = 0;
	let samples = 0;
	const controller = attachBrowserBenchmark({
		root: browser.root, warmupCount: 0, trialCount: 1
		, prepare: () => {
			preparations++;
			return new Promise(resolve => releases.push(resolve));
		}
		, sample: () => { samples++; return { leanMs: 1, javascriptMs: 1 }; }
		, summarize: () => "completed"
	});
	const first = controller.run();
	const second = controller.run();
	browser.enterView();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(preparations, 1);
	browser.events.get("pagehide")();
	assertBenchmarkCancelled(browser);
	const restored = controller.run();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(preparations, 2);
	releases[0]();
	await Promise.all([first, second]);
	assert.equal(samples, 0);
	const repeated = controller.run();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(preparations, 2, "the stale finalizer cannot clear a newer preparation");
	releases[1]();
	await Promise.all([restored, repeated]);
	assert.equal(samples, 1);
	assert.equal(browser.elements.get("[data-benchmark-summary]").textContent, "completed");
});

test("gallery manifest preserves every published demo artifact directory", async () => {
	const manifest = JSON.parse(await readFile(resolve(sourceRoot, "manifest.json"), "utf8"));
	assert.deepEqual(manifest.demos.map(demo => demo.slug), ["lean-tutte", "lean-dijkstra", "lean-flood-fill", "lean-union-find", "lean-topological-sort", "lean-aho-corasick", "lean-lru-cache", "lean-a-star", "lean-tarjan", "lean-token-bucket", "lean-dinic", "lean-myers", "lean-sweep-and-prune", "lean-rendezvous", "lean-ring", "lean-matching", "lean-voxel", "lean-backoff", "lean-life", "lean-discount", "lean-policy"]);
	for(const demo of manifest.demos)
	{
		assert.equal(demo.entrypoint, `${demo.slug}/`);
		assert.ok(demo.theorems.length >= 2);
		await access(resolve(siteRoot, demo.slug, "index.html"));
		await access(resolve(siteRoot, demo.slug, "runtime", `${demo.slug}.wasm`));
	}
});

test("gallery preparation rejects a stale patch record, loader, or Wasm", async t => {
	const dir = await mkdtemp(resolve(tmpdir(), "gallery-runtime-"));
	t.after(() => rm(dir, { recursive: true, force: true }));
	const { runtime } = JSON.parse(await readFile(resolve(repositoryRoot, "poc/lean-link-spike/graph-lock.json")));
	const stamp = runtime.leanCommit + "-" + runtime.patchSetSha256 + "-browser.sha256";
	const files = ["main.mjs", "main.wasm"];
	const record = files.map(file => createHash("sha256").update(file).digest("hex") + "  " + file + "\n").join("");
	for(const file of files) await writeFile(resolve(dir, file), file);
	await writeFile(resolve(dir, "old-browser.sha256"), record);
	await assert.rejects(checkGalleryRuntime(dir, dir), /prepare-runtime\.sh/u);
	await writeFile(resolve(dir, stamp), record);
	await checkGalleryRuntime(dir, dir);
	for(const file of files)
	{
		await writeFile(resolve(dir, file), "stale");
		await assert.rejects(checkGalleryRuntime(dir, dir), /Gallery runtime differs/u);
		await writeFile(resolve(dir, file), file);
	}
});

test("the home page shows the backoff package's source, published files, and receipt", async () => {
	const html = await readFile(resolve(siteRoot, "index.html"), "utf8");
	const info = JSON.parse(await readFile(resolve(siteRoot, "lean-backoff/runtime/package-info.json"), "utf8"));
	const rows = html.replace(/\s+/gu, " ");
	for(const file of ["Backoff.lean", "lean-toolchain", "runtime/lean-backoff.mjs", "runtime/lean-backoff.wasm"])
	{
		const root = file.startsWith("runtime/") ? siteRoot : sourceRoot;
		const bytes = await readFile(resolve(root, "lean-backoff", file));
		const digest = createHash("sha256").update(bytes).digest("hex");
		assert.equal(info.digests["lean-backoff/" + file], digest);
		assert(rows.includes(file.split("/").at(-1) + " " + digest.slice(0, 12) + "…"), file);
	}
	assert(rows.includes("package receipt " + info.receipt.slice(0, 12) + "…"));
});

test("all workbenches share one loader and Wasm within the compressed runtime budget", async () => {
	let shared;
	for(const { slug } of demos.filter(demo => !demo.library))
	{
		const info = JSON.parse(await readFile(resolve(siteRoot, slug, "runtime/package-info.json"), "utf8"));
		const paths = Object.keys(info.digests).filter(path => path.startsWith("shared/")).sort();
		shared ??= paths;
		assert.deepEqual(paths, shared, slug);
	}
	assert.deepEqual(shared.map(file => file.split(".").pop()).sort(), ["mjs", "wasm"]);
	const bundled = (await readdir(resolve(siteRoot, "shared")))
		.filter(file => /^gallery-(?!card\.mjs$).+\.(?:wasm|mjs)$/u.test(file))
		.map(file => "shared/" + file).sort();
	assert.deepEqual(bundled, shared, "Remove obsolete gallery runtimes after regeneration");
	let bytes = 0;
	for(const path of shared) bytes += gzipSync(await readFile(resolve(siteRoot, path))).length;
	assert.ok(bytes <= 700 * 1024, "Shared runtime compressed bytes: " + bytes);
	// A library is linked against the shared runtime published beside its own files, not the gallery's.
	// The two files it names must be the ones published there.
	for(const { slug, runtimeBase } of demos.filter(demo => demo.library))
	{
		const info = JSON.parse(await readFile(resolve(siteRoot, slug, "runtime/package-info.json"), "utf8"));
		const paths = Object.keys(info.digests).filter(path => path.startsWith("shared/")).sort();
		assert.deepEqual(paths.map(file => file.split(".").pop()).sort(), ["mjs", "wasm"], slug);
		assert.notEqual(runtimeBase, "", slug);
		for(const path of paths)
		{
			const file = await readFile(resolve(siteRoot, runtimeBase, path));
			assert.equal(createHash("sha256").update(file).digest("hex"), info.digests[path], path);
		}
	}
});

test("every workbench loads its installed package and publishes a matching example", async () => {
	const codec = await readFile(resolve(sourceRoot, "lean-flood-fill/GalleryWords.lean"), "utf8");
	for(const { slug, runtimeKind, module, runtimeBase } of demos)
	{
		assert.equal(runtimeKind, "package", slug);
		const read = file => readFile(resolve(siteRoot, slug, file), "utf8");
		const info = JSON.parse(await read("runtime/package-info.json"));
		const config = JSON.parse(await readFile(resolve(sourceRoot, slug, "lean-bridge.exports.json"), "utf8"));
		assert.equal(info.name, config.targets.npm.name, slug);
		assert.equal(info.name, "@lean-bridge/" + slug.slice(5), slug);
		assert.ok((await read("example.mjs")).includes(info.name), slug);
		assert.ok((await read(module + ".lean")).includes("namespace " + module), slug);
		const facade = await read("runtime.mjs");
		// A runtime published away from the demo's folder is loaded from that place.
		assert.ok(facade.includes((runtimeBase ? "../" + runtimeBase + slug : ".") + "/runtime/" + slug + ".mjs"), slug);
		assert.doesNotMatch(facade, /_malloc|_free\(|HEAPU|\._lean_/u);
		if(facade.includes("packed-words.mjs"))
			assert.equal(await read("GalleryWords.lean"), codec, slug);
	}
});

test("assembled Pages artifact is commit-bound and base-path safe", async () => {
	const identity = JSON.parse(await readFile(resolve(siteRoot, "build-identity.json"), "utf8"));
	assert.match(identity.commit, /^[0-9a-f]{40}$/u);
	assert.equal(normalizeBase(identity.siteBase), identity.siteBase);
	await access(resolve(siteRoot, ".nojekyll"));
	for(const path of [
		...prerenderPaths.map(route => `${route.slice(1)}index.html`)
		, ...demos.map(demo => `${demo.slug}/index.html`)
	]){
		const html = await readFile(resolve(siteRoot, path), "utf8");
		for(const link of html.matchAll(/(?:href|src)="(\/(?!\/)[^"]*)"/gu))
			assert.ok(link[1].startsWith(identity.siteBase), `${path}: ${link[1]}`);
	}
});

test("published gallery is readable without JavaScript and escapes manifest text", async () => {
	const manifest = JSON.parse(await readFile(resolve(sourceRoot, "manifest.json"), "utf8"));
	const identity = JSON.parse(await readFile(resolve(siteRoot, "build-identity.json"), "utf8"));
	const html = await readFile(resolve(siteRoot, "demos/index.html"), "utf8");
	assert.equal(demos.length, manifest.demos.length + manifest.libraries.length);
	assert.equal((html.match(/class="demo-card(?: |")/gu) ?? []).length, demos.length);
	for(const demo of demos) assert.ok(html.includes(`href="${withBase(identity.siteBase, demo.canonicalPage)}"`));
	const malicious = { ...manifest.demos[0], title: '<script>alert("hello")</script>' };
	assert.doesNotMatch(renderGalleryCard(malicious), /<script>/u);
	assert.throws(() => renderGalleryCard({ ...malicious, entrypoint: "javascript:alert(1)" }), /entrypoint/u);
	assert.throws(() => renderGalleryCard({ ...malicious, accent: "red;display:none" }), /accent/u);
});

test("build identity binds every published Wasm binary, loader, and proof receipt", async () => {
	const identity = JSON.parse(await readFile(resolve(siteRoot, "build-identity.json"), "utf8"));
	assert.equal(identity.schemaVersion, 2);
	assert.ok(["clean", "modified"].includes(identity.sourceState));
	assert.deepEqual(identity.demos, demos.map(demo => demo.slug));
	// Each entry binds its Wasm binary and loader where they are published, and its proof receipt when it has one.
	const expected = [];
	for(const demo of demos)
	{
		const runtime = `${demo.runtimeBase}${demo.slug}/runtime/${demo.slug}`;
		expected.push(runtime + ".wasm", runtime + ".mjs");
		if(await audited(demo)) expected.push(`${demo.slug}/runtime/proof-audit.json`);
	}
	assert.deepEqual(Object.keys(identity.artifacts).sort(), expected.sort());
	for(const [path, receipt] of Object.entries(identity.artifacts))
	{
		const bytes = await readFile(resolve(siteRoot, path));
		assert.equal(receipt.bytes, bytes.length, path);
		assert.equal(receipt.sha256, createHash("sha256").update(bytes).digest("hex"), path);
	}
});

test("union-find places its shared browser benchmark after the editable sample", async () => {
	const html = await readFile(resolve(siteRoot, "demos/lean-union-find/index.html"), "utf8");
	assert.equal((html.match(/id="site-grid"/gu) || []).length, 1);
	assert.doesNotMatch(html, /id="panel-trials"/u);
	assert.match(html, /Five excluded runs warm both solvers/u);
	assert.match(html, /partition the same 653 elements and 2,611 links 100 times/u);
	assert.match(html, /id="browser-benchmark"/u);
	assert.match(html, /data-benchmark-histogram/u);
	assert.match(html, /Run again/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"site-grid\""));
	await access(resolve(siteRoot, "lean-union-find/percolation.mjs"));
});

test("topological sort publishes both graph outcomes and its standalone benchmark", async () => {
	const html = await readFile(resolve(siteRoot, "demos/lean-topological-sort/index.html"), "utf8");
	assert.match(html, /id="healthy-preset"/u);
	assert.match(html, /id="cycle-preset"/u);
	assert.match(html, /id="dependency-list"/u);
	assert.match(html, /Five excluded runs warm both solvers/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"graph-canvas\""));
	await access(resolve(siteRoot, "lean-topological-sort/runtime", "lean-topological-sort.wasm"));
});

test("Aho–Corasick publishes editable overlapping scans and its byte matcher", async () => {
	const html = await readFile(resolve(siteRoot, "demos/lean-aho-corasick/index.html"), "utf8");
	assert.match(html, /id="patterns"/u);
	assert.match(html, /id="highlighted-text"/u);
	assert.match(html, /data-scenario="operations"/u);
	assert.match(html, /data-scenario="moderation"/u);
	assert.match(html, /data-scenario="threats"/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"highlighted-text\""));
	await access(resolve(siteRoot, "lean-aho-corasick/runtime", "lean-aho-corasick.wasm"));
});

test("every proof demo publishes an automatic prewarmed browser benchmark", async () => {
	// A library has no JavaScript reference to time, so its page carries no benchmark.
	for(const demo of demos.filter(entry => entry.library))
		assert.doesNotMatch(await readFile(resolve(siteRoot, `${demo.canonicalPage.slice(1)}index.html`), "utf8"), /id="browser-benchmark"/u);
	for(const demo of demos.filter(entry => !entry.library))
	{
		const path = `${demo.canonicalPage.slice(1)}index.html`;
		const html = await readFile(resolve(siteRoot, path), "utf8");
		assert.match(html, /id="browser-benchmark"/u);
		assert.match(html, /Five excluded runs warm both (?:solvers|implementations)/u);
		assert.match(html, /data-benchmark-histogram/u);
		assert.match(html, /Run again/u);
		if(demo.renderingMode === "standalone")
		{
			assert.match(html, /\.\.\/shared\/demo-page\.mjs/u);
			assert.match(html, /\.\.\/shared\/proof-page\.css/u);
		}
	}
	await access(resolve(siteRoot, "shared/browser-benchmark.mjs"));
	await access(resolve(siteRoot, "shared/browser-benchmark.css"));
	await access(resolve(siteRoot, "shared/demo-page.mjs"));
	await access(resolve(siteRoot, "shared/proof-page.css"));
});

test("LRU publishes the shared benchmark workload required by its browser entry point", async () => {
	const app = await readFile(resolve(siteRoot, "lean-lru-cache/workbench.mjs"), "utf8");
	assert.match(app, /from "\.\/benchmark-workload\.mjs"/u);
	const workload = await readFile(resolve(siteRoot, "lean-lru-cache/benchmark-workload.mjs"), "utf8");
	assert.match(workload, /from "\.\/runtime\.mjs"/u);
	await access(resolve(siteRoot, "lean-lru-cache/runtime.mjs"));
	await access(resolve(siteRoot, "lean-lru-cache/Lru.lean"));
});

test("A* publishes both graph comparisons, benchmark dependencies, and shared proof sources", async () => {
	const root = resolve(siteRoot, "lean-a-star");
	const html = await readFile(resolve(siteRoot, "demos/lean-a-star/index.html"), "utf8");
	assert.match(html, /data-comparator-theorem="solve_total"/u);
	assert.match(html, /LeanAStar\.solve_unreachable/u);
	assert.match(html, /Dijkstra/u);
	for(const file of ["terrain.mjs", "reference.mjs", "browser-benchmark.mjs", "benchmark-workload.mjs"])
		await access(resolve(root, file));
	for(const file of ["DijkstraCore.lean", "Dijkstra.lean"])
		assert.equal(await readFile(resolve(root, file), "utf8")
			, await readFile(resolve(sourceRoot, "lean-dijkstra", file), "utf8")
			, `${file} must match the maintained shared source`);
});

test("Tarjan publishes its editable graph, exact exported partition proof, and benchmark", async () => {
	const root = resolve(siteRoot, "lean-tarjan");
	const html = await readFile(resolve(siteRoot, "demos/lean-tarjan/index.html"), "utf8");
	assert.match(html, /id="toggle-feedback"/u);
	assert.match(html, /id="collapse-groups"/u);
	assert.match(html, /id="import-list"/u);
	assert.match(html, /data-comparator-theorem="solve_total"/u);
	assert.match(html, /LeanTarjan\.exported_same_iff/u);
	assert.match(html, /LeanTarjan\.condensation_acyclic/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"graph-canvas\""));
	for(const file of ["graph.mjs", "reference.mjs", "browser-benchmark.mjs", "benchmark-workload.mjs"])
		await access(resolve(root, file));
});

test("token bucket publishes its request timeline, exact admission proof, and benchmark", async () => {
	const root = resolve(siteRoot, "lean-token-bucket");
	const html = await readFile(resolve(siteRoot, "demos/lean-token-bucket/index.html"), "utf8");
	for(const id of ["replay-example", "send-request", "play-clock", "request-timeline", "reset-bucket"])
		assert.ok(html.includes(`id="${id}"`));
	assert.match(html, /data-comparator-theorem="exportedRun_no_over_admission"/u);
	assert.match(html, /LeanTokenBucket\.exportedStep_admitted_iff/u);
	assert.match(html, /LeanTokenBucket\.retryDelay_earliest/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"request-timeline\""));
	for(const file of ["scenario.mjs", "reference.mjs", "browser-benchmark.mjs", "benchmark-workload.mjs"])
		await access(resolve(root, file));
	const audit = JSON.parse(await readFile(resolve(root, "runtime/proof-audit.json"), "utf8"));
	for(const theorem of ["refill_eq", "exportedRun_no_over_admission", "request_retry_earliest", "exportedRun_word_bounds", "replay_eq"])
		assert.ok(audit.theorems.includes(theorem));
});

test("Dinic publishes its capacity editor, optimality proof, and benchmark dependencies", async () => {
	const root = resolve(siteRoot, "lean-dinic");
	const html = await readFile(resolve(siteRoot, "demos/lean-dinic/index.html"), "utf8");
	for(const id of ["widen-bottleneck", "network-svg", "edge-capacity", "cut-links", "reset-network"])
		assert.ok(html.includes(`id="${id}"`));
	assert.match(html, /data-comparator-theorem="solve_total"/u);
	assert.match(html, /LeanDinic\.exported_optimal/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"network-svg\""));
	for(const file of ["network.mjs", "reference.mjs", "browser-benchmark.mjs", "benchmark-workload.mjs"])
		await access(resolve(root, file));
	const audit = JSON.parse(await readFile(resolve(root, "runtime/proof-audit.json"), "utf8"));
	for(const theorem of ["solve_total", "exported_optimal", "flow_cut_upper_bound", "matching_cut_edges"])
		assert.ok(audit.theorems.includes(theorem));
});

test("Myers publishes its editable diff, exact reconstruction proof, and benchmark", async () => {
	const root = resolve(siteRoot, "lean-myers");
	const html = await readFile(resolve(siteRoot, "demos/lean-myers/index.html"), "utf8");
	for(const id of ["before-text", "after-text", "swap-text", "diff-preview", "edit-count", "replay-title"])
		assert.ok(html.includes(`id="${id}"`));
	assert.match(html, /data-comparator-theorem="solve_total"/u);
	assert.match(html, /LeanMyers\.exported_shortest/u);
	assert.match(html, /LeanMyers\.exported_reconstructs/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"diff-preview\""));
	for(const file of ["scenario.mjs", "reference.mjs", "browser-benchmark.mjs", "benchmark-workload.mjs"])
		await access(resolve(root, file));
	const audit = JSON.parse(await readFile(resolve(root, "runtime/proof-audit.json"), "utf8"));
	for(const theorem of ["solve_total", "exported_shortest", "exported_patch_reconstructs", "solveExport_words_bounded"])
		assert.ok(audit.theorems.includes(theorem));
});

test("sweep and prune publishes its draggable scene, both pair sets, and exact proof", async () => {
	const root = resolve(siteRoot, "lean-sweep-and-prune");
	const html = await readFile(resolve(siteRoot, "demos/lean-sweep-and-prune/index.html"), "utf8");
	for(const id of ["scene", "projection", "toggle-motion", "step-motion", "new-scene", "candidate-count", "overlap-count"])
		assert.ok(html.includes(`id="${id}"`));
	assert.match(html, /data-comparator-theorem="solve_total"/u);
	assert.match(html, /LeanSweep\.exported_candidates_exact/u);
	assert.match(html, /LeanSweep\.exported_overlaps_exact/u);
	assert.ok(html.indexOf("id=\"browser-benchmark\"") > html.indexOf("id=\"projection\""));
	for(const file of ["scenario.mjs", "reference.mjs", "browser-benchmark.mjs", "benchmark-workload.mjs"])
		await access(resolve(root, file));
	const audit = JSON.parse(await readFile(resolve(root, "runtime/proof-audit.json"), "utf8"));
	for(const theorem of ["solve_total", "exported_candidates_exact", "exported_overlaps_exact", "exported_overlaps_unique"])
		assert.ok(audit.theorems.includes(theorem));
});

test("browser proof bundles include every local import in dependency order", async () => {
	const manifest = JSON.parse(await readFile(resolve(siteRoot, "manifest.json"), "utf8"));
	for(const demo of manifest.demos)
	{
		const root = resolve(siteRoot, demo.slug);
		const route = demos.find(entry => entry.slug === demo.slug).canonicalPage;
		const html = await readFile(resolve(siteRoot, route.slice(1), "index.html"), "utf8");
		const core = html.match(/data-proof-core="([^"]+)"/u)[1];
		const proof = html.match(/data-proof-module="([^"]+)"/u)[1];
		const dependencies = (html.match(/data-proof-dependencies="([^"]*)"/u)?.[1] || "")
			.split(",").filter(Boolean);
		const files = [core, ...dependencies, proof];
		const audit = JSON.parse(await readFile(resolve(root, "runtime/proof-audit.json"), "utf8"));
		assert.deepEqual(Object.keys(audit.sourceFiles).sort(), [...files].sort(), demo.slug);
		for(const [index, file] of files.entries())
		{
			const source = await readFile(resolve(root, file), "utf8");
			assert.equal(Buffer.byteLength(source), audit.sourceFiles[file].bytes, `${demo.slug}/${file}`);
			assert.equal(createHash("sha256").update(source).digest("hex"),
				audit.sourceFiles[file].sha256, `${demo.slug}/${file}`);
			for(const imported of source.matchAll(/^import (\w+)$/gmu))
			{
				if(["Init", "Std"].includes(imported[1])) continue;
				assert.ok(files.slice(0, index).includes(`${imported[1]}.lean`),
					`${demo.slug}/${file}: checker bundle must load ${imported[1]} first`);
			}
		}
	}
});

test("published routes, static pages, and search retain exact output identities", async () => {
	const identity = JSON.parse(await readFile(resolve(siteRoot, "build-identity.json"), "utf8"));
	const routes = JSON.parse(await readFile(resolve(siteRoot, "routes.json"), "utf8"));
	assert.deepEqual(routes, identity.routes);
	assert.deepEqual(routes.prerender, prerenderPaths);
	assert.deepEqual(routes.demos.filter(demo => demo.renderingMode === "react").map(demo => demo.slug),
		demos.map(demo => demo.slug));
	for(const [path, receipt] of Object.entries(identity.staticFiles))
	{
		assert.ok(!Object.hasOwn(identity.artifacts, path));
		assert.notEqual(path, "build-identity.json");
		assert.doesNotMatch(path, /(?:^|\/)(?:\.env|\.vite|node_modules|__spa-fallback\.html)(?:\/|$)|\.test\.mjs$/u);
		const bytes = await readFile(resolve(siteRoot, path));
		assert.equal(receipt.bytes, bytes.length, path);
		assert.equal(receipt.sha256, createHash("sha256").update(bytes).digest("hex"), path);
	}
	assert.ok(identity.staticFiles["404.html"]);
	assert.ok(identity.staticFiles["routes.json"]);
	assert.ok(identity.staticFiles["search.bin"]);
	assert.equal(await readFile(resolve(siteRoot, "404.html"), "utf8"),
		await readFile(resolve(siteRoot, "404/index.html"), "utf8"));
	await checkCorpus(siteRoot);
});

test("every canonical guide renders its content without hidden streaming fragments", async () => {
	for(const page of docPages.filter(entry => entry.source))
	{
		const html = await readFile(resolve(siteRoot, page.route.slice(1), "index.html"), "utf8");
		assert.doesNotMatch(html, /Loading guide|<(?:div|template)\b[^>]*id="[SB]:/u, page.route);
		assert.match(html, /<article>\s*<(?:!--\$-->|h1)/u, page.route);
	}
});

test("migrated addresses redirect to canonical workbenches without losing raw artifacts", async () => {
	const identity = JSON.parse(await readFile(resolve(siteRoot, "build-identity.json"), "utf8"));
	for(const demo of demos.filter(entry => entry.renderingMode === "react"))
	{
		const html = await readFile(resolve(siteRoot, demo.slug, "index.html"), "utf8");
		assert.match(html, /http-equiv="refresh"/u);
		assert.ok(html.includes(`href="${withBase(identity.siteBase, demo.canonicalPage)}"`));
		assert.match(html, /location\.replace\([^<]+\+location\.search\+location\.hash\)/u);
		// An entry without a proof receipt still publishes its Lean module beside the loader.
		const sources = await audited(demo)
			? Object.keys(JSON.parse(await readFile(resolve(siteRoot, demo.slug, "runtime/proof-audit.json"), "utf8")).sourceFiles)
			: [demo.module + ".lean"];
		for(const file of [...sources, "runtime.mjs"]) await access(resolve(siteRoot, demo.slug, file));
		await access(resolve(siteRoot, demo.runtimeBase, demo.slug, "runtime", `${demo.slug}.wasm`));
	}
	for(const demo of demos.filter(entry => entry.renderingMode === "standalone"))
	{
		const standalone = await readFile(resolve(siteRoot, demo.slug, "index.html"), "utf8");
		assert.ok(standalone.includes(`data-site-base="${identity.siteBase}"`));
	}
});
