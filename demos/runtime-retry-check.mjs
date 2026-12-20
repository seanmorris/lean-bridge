/**
 * Retry each real Wasm runtime after a failed first initialization in Chromium.
 *
 * Run with a served gallery root, including a nested Pages prefix if present.
 *
 * @file
 */

import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8765/demos/");
if(!base.pathname.endsWith("/")) base.pathname += "/";
const response = await fetch(new URL("manifest.json", base));
assert.ok(response.ok, "The served gallery manifest must be available");
const manifest = await response.json();
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium"
	, headless: true, args: ["--no-sandbox"]
});

try
{
	for(const { slug, entrypoint, runtimeKind, packageAdapter } of manifest.demos)
	{
		const page = await browser.newPage();
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		const root = new URL(entrypoint, base);
		const runtime = new URL("runtime.mjs", root).href;
		const wasm = new URL(`runtime/${slug}.wasm`, root).href;
		// Use an inert response from the actual server. A fulfilled navigation
		// has no network address and Chromium blocks LAN imports from it.
		const fixture = new URL("manifest.json", base).href;
		let failing = true;
		let rejectedFetches = 0;
		let successfulFetches = 0;
		await page.route(wasm, route => {
			if(failing)
			{
				rejectedFetches++;
				return route.abort("failed");
			}
			successfulFetches++;
			return route.continue();
		});
		try
		{
			await page.goto(fixture);
			assert.equal(runtimeKind, "package");
			// Concurrent callers must share one attempt, even when it fails.
			const rejected = await page.evaluate(async url => {
				const load = () => import(url).then(api => (api.ready ?? api.initRuntime)?.());
				const results = await Promise.allSettled([load(), load()]);
				return results.every(result => result.status === "rejected");
			}, runtime);
			assert(rejected && rejectedFetches === 1, slug);
			failing = false;
			if(!packageAdapter)
			{
				// Direct re-exports need a fresh module registry; lazy adapters do not.
				await page.reload();
				const matched = await page.evaluate(async url => {
					const workload = await import(url);
					const bench = await workload.createBenchmark();
					try
					{ return Number.isFinite(bench.sample(0).leanMs); }
					finally
					{ bench.dispose(); }
				}, new URL("benchmark-workload.mjs", root).href);
				assert(matched && successfulFetches === 1, slug);
				assert.deepEqual(errors, []);
				console.log(`Runtime retry passed: ${slug}, failed import, reload, installed execution.`);
				continue;
			}
			const shared = await page.evaluate(async url => {
				globalThis.retryRuntime = await import(url);
				globalThis.retryLoad = globalThis.retryRuntime.initRuntime ?? globalThis.retryRuntime.ready;
				const modules = await Promise.all([globalThis.retryLoad(), globalThis.retryLoad(), globalThis.retryLoad()]);
				return modules.every(api => api === modules[0]);
			}, runtime);
			assert(shared, slug);
			const works = await page.evaluate(async name => {
				const api = globalThis.retryRuntime;
				const words = (...values) => Uint32Array.of(...values);
				switch(name)
				{
					case "lean-dijkstra":
						return (await api.shortestPath({ vertexCount: 1, offsets: words(0, 0)
							, targets: words(), weights: words(), start: 0, target: 0 }))[0] === 0;
					case "lean-flood-fill":
						return (await api.reachable({
							vertexCount: 1, offsets: words(0, 0), targets: words()
							, allowedVertices: words(1), allowedEdges: words(), start: 0
						}))[0] === 0;
					case "lean-union-find":
						return (await api.partition({ elementCount: 1, links: words() })).representatives[0] === 0;
					case "lean-topological-sort":
						return (await api.sortGraph({ vertexCount: 1, edges: words() })).vertices[0] === 0;
					case "lean-aho-corasick":
					{
						const matcher = await api.prepareMatcher(["a"]);
						try
						{ return [...matcher.scanBytes("a")].join(",") === "0,0,1"; }
						finally
						{ matcher.dispose(); }
					}
					case "lean-lru-cache":
					{
						const cache = await api.createCache(1);
						try
						{ cache.put(7, 9); return cache.get(7).value === 9; }
						finally
						{ cache.dispose(); }
					}
					case "lean-a-star":
						return (await api.solveGraph({
							vertexCount: 1, offsets: words(0, 0), targets: words()
							, weights: words(), heuristic: words(0), start: 0, target: 0
						})).path[0] === 0;
					case "lean-tarjan":
						return (await api.solveGraph({
							vertexCount: 1, offsets: words(0, 0), targets: words()
						})).labels[0] === 0;
					case "lean-token-bucket":
					{
						const bucket = await api.createBucket({ capacity: 1, rate: 0 });
						try
						{ return bucket.request(0, 1).allowed; }
						finally
						{ bucket.dispose(); }
					}
					case "lean-dinic":
						return (await api.solveGraph({
							vertexCount: 2, source: 0, sink: 1, offsets: words(0, 1, 1)
							, targets: words(1), capacities: words(3)
						})).value === 3;
					case "lean-myers":
						return (await api.diffTokens(words(1), words(2))).distance === 2;
					case "lean-sweep-and-prune":
						return [...(await api.findOverlaps({ boxes: new Int32Array(8), dimensions: 2 })).overlaps]
							.join(",") === "0,1";
					case "lean-tutte":
					{
						const check = await api.createChecker();
						return check({ width: 1, height: 1, levels: words(1, 0)
							, squares: words(0, 0, 1, 0, 1) }).tiling;
					}
					default: throw new Error(`No runtime probe for ${name}`);
				}
			}, slug);
			assert.equal(works, true, `${slug}: the recovered runtime must execute its real Lean algorithm`);
			await page.evaluate(async () => { await globalThis.retryLoad(); });
			assert.equal(successfulFetches, 1, `${slug}: successful initialization must remain cached`);
			assert.deepEqual(errors, [], `${slug}: handled initialization failures must not escape as page errors`);
			console.log(`Runtime retry passed: ${slug}, shared failure, in-page retry, compiled execution.`);
		}
		finally
		{ await page.close(); }
	}
}
finally
{ await browser.close(); }
