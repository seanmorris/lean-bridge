/** @file Run every budget in isolation and report all failures in one CI pass. */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

// List required workloads explicitly: deleting a benchmark must fail the gate.
const workloads = [
	"lean-dijkstra"
	, "lean-flood-fill"
	, "lean-union-find"
	, "lean-topological-sort"
	, "lean-aho-corasick"
	, "lean-lru-cache"
	, "lean-a-star"
	, "lean-tarjan"
	, "lean-token-bucket"
	, "lean-dinic"
	, "lean-myers"
	, "lean-sweep-and-prune"
	, "lean-tutte"
];
const failures = [];
for(const slug of workloads)
{
	console.log("\nBenchmark:", slug);
	const script = join(import.meta.dirname, slug, "benchmark.mjs");
	const result = spawnSync(process.execPath, [script, "--assert"], {
		stdio: "inherit", timeout: 120_000, killSignal: "SIGKILL"
	});
	if(result.status !== 0)
	{
		console.error(slug, result.error ?? result.signal ?? result.status);
		failures.push(slug);
	}
}
console.log(`\n${workloads.length} suites measured; ${failures.length} failed.`);
if(failures.length)
{
	console.error("Failed demo benchmarks: " + failures.join(", "));
	process.exitCode = 1;
}
