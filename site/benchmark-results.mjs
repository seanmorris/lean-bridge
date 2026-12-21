/** @file Generate the language comparison from pinned, offline CI observations. */
import assert from 'node:assert/strict';

const labels = {
	'browser-javascript': 'JavaScript (Chromium)'
	, 'node-javascript': 'JavaScript (Node)'
	, 'node-typescript': 'TypeScript (compiled, Node)'
	, c: 'C', cpp: 'C++', dotnet: 'C# (.NET)', jvm: 'Java (JVM)'
	, 'php-native': 'PHP (native)', 'php-wasm': 'PHP-Wasm'
	, python: 'Python', ruby: 'Ruby', rust: 'Rust'
};
const other = { perl: 'Perl · addition', 'wit-wasi': 'WIT/WASI · process' };
const repo = 'https://github.com/seanmorris/lean-bridge/actions/runs/';
const stamp = run => run.date.slice(5, 16).replace('T', ' ');
const link = run => '[' + run.revision.slice(0, 8) + '](' + repo + run.run + ')';
const format = ns => {
	assert(Number.isFinite(ns) && ns > 0);
	if(ns >= 1e6) return (ns / 1e6).toFixed(2) + ' ms';
	if(ns >= 1e3) return (ns / 1e3).toFixed(2) + ' µs';
	return ns.toFixed(1) + ' ns';
};
const cpu = model => model.replace(/\(R\)|PLATINUM|CPU @ .*|\d+-Core Processor/gi, '')
	.replace(/intel xeon/i, 'Xeon').replace('AMD EPYC', 'EPYC').replace(/\s+/g, ' ').trim();
const table = (titles, rows) => [titles, titles.map(() => '---'), ...rows]
	.map(cells => '| ' + cells.join(' | ') + ' |').join('\n');

/**
 * Keep unlike measurements out of the shared workload.
 *
 * @param runs - Newest first.
 * @param names - Public labels for this group of measurements.
 */
function consumerTable(runs, names)
{
	const cell = (run, key) => {
		const sample = run.calls[key];
		const wasi = key === 'wit-wasi';
		const operation = wasi ? 'read-box host process' : key === 'perl'
			? 'Generated XS call to Lean UInt32 addition' : 'retained Box read';
		assert.equal(sample.operation, operation);
		assert.equal(sample.timingMode, wasi ? 'whole-invocation' : 'steady-state');
		assert.equal(sample.iterations, wasi ? 20 : 100000);
		assert.equal(sample.environment.architecture, 'x64');
		assert.equal(sample.environment.platform, 'linux');
		const model = cpu(sample.environment.cpu);
		assert.match(model, /^[\w .-]+$/);
		return format(sample.durationNanoseconds / sample.iterations) + ' (' + model + ')';
	};
	const rows = Object.entries(names).map(([key, name]) => [name, ...runs.map(run => cell(run, key))]);
	return table(['Consumer', ...runs.map(stamp)], rows);
}

/**
 * Render a readable Markdown version even outside the interactive site.
 *
 * @param data - Output from scripts/import-benchmarks.mjs.
 */
export function benchmarkGuide(data)
{
	const { runs, performance: perf } = data;
	assert.equal(runs.length, 3);
	for(const run of [...runs, perf])
	{
		assert(Number.isSafeInteger(run.run));
		assert.match(run.revision, /^[a-f0-9]{40}$/);
		assert.equal(new Date(run.date).toISOString().replace('.000Z', 'Z'), run.date);
	}
	for(const run of runs) assert.deepEqual(Object.keys(run.calls).sort(), Object.keys({ ...labels, ...other }).sort());
	const tasks = (stats, names) => table(['Operation', 'Samples', 'Median', 'p95'],
		Object.entries(names).map(([id, label]) => {
			const { samples, medianNs, p95Ns } = stats[id];
			assert(Number.isSafeInteger(samples) && samples > 0 && medianNs <= p95Ns);
			return [label, samples, format(medianNs), format(p95Ns)];
		})
	);
	const calls = tasks(perf.operations, {
		scalarLeanClosure: 'Call a Lean closure with one number'
		, retainedBoxRead: 'Read a retained object'
		, copiedRecordSmall: 'Copy a record with 8 values'
		, copiedRecord1024Items: 'Copy a record with 1,024 values'
		, callback: 'Call back into JavaScript', nestedCallback: 'Nested callback'
	});
	const spatial = tasks(perf.spatial, {
		nearest: 'Find the nearest point', range: 'Find points in a range'
		, insert: 'Insert a point'
	});
	const shared = perf.libraries.filter(row => row.profile === 'lazy');
	assert.deepEqual(shared.map(row => row.count), [1, 3, 10, 50]);
	const memory = table(['Libraries', 'Files (bytes)', 'Shared (MiB)', 'Isolated (MiB)'], shared.map(row => {
		const isolated = perf.libraries.find(r => r.profile === 'isolated' && r.count === row.count);
		assert(row.bytes > 0 && row.memory > 0 && isolated.memory > 0);
		return [row.count, row.bytes.toLocaleString('en-US'), row.memory / 1048576, isolated.memory / 1048576];
	}));
	const startup = table(['Libraries', 'Create runtime', 'Load libraries', 'First call'],
		shared.map(row => [row.count, format(row.factoryNs), format(row.loadNs), format(row.firstNs)]));
	const history = runs.map(r => r.date.slice(0, 16).replace('T', ' ') + ' UTC: ' + link(r)).join('; ');
	return `# Performance by language and runtime

How much time does a call into Lean add to an application? To measure a small call, each consumer installs a generated package, creates a Lean object called \`Box\`, and reads the same number from it 100,000 times. The table shows the average time per read through the public API, including the work the binding does.

## Calls through installed packages

Each column is a GitHub Actions run. The headings show month, day, and time in UTC. The jobs ran on different Linux x64 machines. Compare a row across runs before drawing conclusions from differences between languages.

${consumerTable(runs, labels)}

The Node tests use JavaScript in both cases. The TypeScript test compiles the caller before timing it. PHP-Wasm includes conversion of the integer result and the checksum. These are warm calls, not application startup times.

## Other workloads

Perl adds two unsigned 32-bit integers through its XS binding. The reported time per call comes from the median of nine warmed samples. WIT/WASI launches a Wasmtime host, loads the component, and reads the value once per invocation. Its time is the average of 20 invocations.

${consumerTable(runs, other)}

Consumer runs: ${history}. The links identify the tested revisions, which can differ from the branch heads for pull requests.

## Data conversion and callbacks

The following measurements come from a separate [performance workflow](${repo}${perf.run}) on ${perf.date.slice(0, 10)}, revision ${link(perf)}. The binding tests ran on Node ${perf.environment.node} with a ${cpu(perf.environment.cpu)} processor.

${calls}

### What the samples measure

Each sample averages a batch of calls. The median is the middle sample. The p95 column shows the time at or below which 95% of the samples fell. The record tests round-trip numbers, bytes, and text. They include the operation itself, conversion in both directions, and checks on the result.

## Startup and memory

This test loads a chain of small libraries from local files with a warm filesystem cache. Each library adds a constant to an integer. The three phases below have separate timers. Each configuration ran once, so a shorter time for a larger chain may reflect timing variation.

${startup}

With a shared runtime, the libraries use one WebAssembly memory. In the isolated configuration, each library gets its own runtime. File sizes cover the uncompressed runtime and modules in the shared test. Memory is allocated Wasm linear memory after the first call, not total process memory.

${memory}

## Spatial queries

A spatial index starts with ${perf.workload.pointCount} points in two dimensions. The test checks ${perf.workload.operationCount} operations against expected results, including these queries and updates. The times below use the lazy-loading configuration.

${spatial}

## Compare equivalent work

Check what each call returns. For example, the [collision detection demo](../../demos/lean-sweep-and-prune/) times the construction of both output arrays. Counting collisions without returning the pairs would measure less work.

### Read the four numbers

Each demo reports the Lean median, Lean p95, JavaScript median, and relative cost. These measure a whole operation in your browser, not just a call through the binding. Open **How to read the chart** beside the graph for the sampling method.

## Run a useful comparison

The [recorded inputs and results](../evidence/benchmark-runs.json) include CPU models, durations, sample counts, and archive hashes. The tables show individual CI runs. A difference between two runs is a reason to repeat the measurement on the same hardware.

From a checkout with the [build tools](../lean/setup.md) installed, follow the [consumer checks](../contributing/testing.md) and the [performance workflow](../evidence/performance-ci.md). Use the same revision, workload, and runtime profile when comparing results.
`;
}
