#!/usr/bin/env node
/**
 * Tests the PHP native package consumer workflow.
 *
 * @file
 */


import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

import {
	STEADY_STATE_BOX_VALUE,
	STEADY_STATE_MEASURED_ITERATIONS,
	STEADY_STATE_OPERATION,
	STEADY_STATE_WARMUP_ITERATIONS,
	writeConsumerPerformance,
} from "../src/adoption/consumer-performance.mjs";

const option = name => {
	const index = process.argv.indexOf(name);
	return index === -1 ? null : process.argv[index + 1];
};

const packageRoot = resolve(option("--package") ?? "build/consumer-php-native");
const run = promisify(execFile);
const consumer = await mkdtemp(join(tmpdir(), "lean-bridge-php-native-consumer-"));

const makeWritable = async path => {
	await chmod(path, 0o755);
	for(const entry of await readdir(path, { withFileTypes: true }))
	{
		const child = join(path, entry.name);
		if(entry.isDirectory()) await makeWritable(child);
		else await chmod(child, 0o644);
	}
};

try
{
	const composerPackage = join(consumer, "component");
	await cp(join(packageRoot, "share/php/component"), composerPackage, { recursive: true });
	await makeWritable(composerPackage);
	await run("composer", [
		"dump-autoload"
		, "--working-dir", composerPackage
		, "--no-interaction"
		, "--no-scripts"
		, "--quiet"
	], { maxBuffer: 16 * 1024 * 1024 });

	const program = join(consumer, "index.php");
	await writeFile(program, `<?php
declare(strict_types=1);

require __DIR__ . '/component/vendor/autoload.php';

use LeanAlpha\\Box;
use LeanAlpha\\Bytes;
use LeanAlpha\\Payload;
use function LeanAlpha\\makeAdder;
use function LeanAlpha\\roundTrip;
use function LeanAlpha\\withCallback;

$box = new Box(${STEADY_STATE_BOX_VALUE});
$same = $box->identity();
$payload = roundTrip(new Payload(false, 8, 'consumer', Bytes::fromString("\\x00\\x7f\\xff"), [1, 5, 13]));
$addTwo = makeAdder(2);
$iterations = ${STEADY_STATE_MEASURED_ITERATIONS};
for ($index = 0; $index < ${STEADY_STATE_WARMUP_ITERATIONS}; ++$index) $box->read();
$checksum = 0;
$started = hrtime(true);
for ($index = 0; $index < $iterations; ++$index) $checksum += $box->read();
$durationNanoseconds = hrtime(true) - $started;
$result = [
    'extension' => extension_loaded('lean_alpha'),
    'box' => $box->read(),
    'identity' => $same === $box,
    'payload' => [$payload->enabled, $payload->count, $payload->label, bin2hex($payload->bytes->toString()), $payload->values],
    'callback' => withCallback(40, static fn(int $value): int => $value),
    'closure' => $addTwo(40),
    'performance' => ['iterations' => $iterations, 'durationNanoseconds' => $durationNanoseconds, 'checksum' => $checksum],
];
$addTwo->close();
$box->close();
$snapshot = (new LeanAlpha\\Internal\\NativeTransport())->runtimeSnapshot();
$result['runtimeInitRuns'] = $snapshot['runtimeInitRuns'];
$result['componentInitRuns'] = $snapshot['componentInitRuns'];
$result['liveIdentities'] = $snapshot['liveIdentities'];
echo json_encode($result, JSON_THROW_ON_ERROR);
`);

	const extension = join(packageRoot, "lib/php/lean_alpha.so");
	const boundarySource = await readFile(new URL("../tests/fixtures/php-uint32-boundaries.php", import.meta.url), "utf8");
	const argumentSource = await readFile(new URL("../tests/fixtures/php-strict-arguments.php", import.meta.url), "utf8");
	const argumentChecks = {};
	const boundaryChecks = {};
	for(const [mode, strict] of [["strict", 1], ["weak", 0]])
	{
		const probe = async (name, source) => {
			const file = join(consumer, `${name}-${mode}.php`);
			assert.ok(source.includes("declare(strict_types=1);"));
			await writeFile(file, source.replace("strict_types=1", `strict_types=${strict}`));
			const { stdout, stderr } = await run("php", [
				"-n", "-d", `extension=${extension}`, "-r"
				, `require ${JSON.stringify(join(composerPackage, "vendor/autoload.php"))}; echo json_encode(require ${JSON.stringify(file)}, JSON_THROW_ON_ERROR);`
			]);
			assert.equal(stderr, "");
			return JSON.parse(stdout);
		};
		argumentChecks[mode] = await probe("arguments", argumentSource);
		assert.deepEqual(argumentChecks[mode], {
			rejected: ["box", "enabled", "count", "label", "element", "bytes", "capture", "callback", "adder"]
			, reused: 42
		});
		const report = await probe("uint32", boundarySource);
		assert.equal(report.integerBytes, 8);
		assert.deepEqual(report.values, ["0", "2147483647", "2147483648", "4294967295"]);
		assert.equal(report.liveIdentities, 0);
		assert.ok(report.checks >= 100);
		boundaryChecks[mode] = report.checks;
	}
	const documentationProgram = join(consumer, "main.php");
	await cp(new URL("../tests/fixtures/documentation/consumers/php-native/main.php", import.meta.url), documentationProgram);
	const documentation = await run("php", ["-n", "-d", `extension=${extension}`, documentationProgram], {
		maxBuffer: 16 * 1024 * 1024
	});
	const documentationExpected = { box: 41, identity: true, payload: [true, 9, "consumer", "007fff", [1, 5, 13]], callback: 42, closure: 42 };
	if(documentation.stderr !== "" || JSON.stringify(JSON.parse(documentation.stdout)) !== JSON.stringify(documentationExpected))
	{
		throw new Error(`native PHP documentation result mismatch: ${documentation.stderr || documentation.stdout}`);
	}
	const { stdout, stderr } = await run("php", ["-n", "-d", `extension=${extension}`, program], {
		maxBuffer: 16 * 1024 * 1024
	});
	if(stderr !== "") throw new Error(`native PHP consumer wrote to stderr: ${stderr}`);
	const result = JSON.parse(stdout);
	const performance = result.performance;
	delete result.performance;
	const expected = {
		extension: true
		, box: STEADY_STATE_BOX_VALUE
		, identity: true
		, payload: [true, 9, "consumer", "007fff", [1, 5, 13]]
		, callback: 42
		, closure: 42
		, runtimeInitRuns: 1
		, componentInitRuns: 1
		, liveIdentities: 0
	};
	if(JSON.stringify(result) !== JSON.stringify(expected))
	{
		throw new Error(`native PHP result mismatch: ${JSON.stringify(result)}`);
	}
	if(performance.checksum !== STEADY_STATE_BOX_VALUE * performance.iterations) throw new Error("native PHP performance checksum failed");
	await writeConsumerPerformance({
		consumer: "php-native"
		, operation: STEADY_STATE_OPERATION
		, timingMode: "steady-state"
		, scope: "steady-state generated PHP API call through the native Zend extension"
		, iterations: performance.iterations
		, durationNanoseconds: performance.durationNanoseconds
	});
	process.stdout.write(`${JSON.stringify({ ...result, boundaryChecks, argumentChecks }, null, 2)}\n`);
} finally
{
	await rm(consumer, { recursive: true, force: true });
}
