/**
 * Start one PHP-Wasm instance on Node and run one measuring caller in it.
 * PHP_WASM names the directory of the php-wasm 0.1.0 npm package. One line
 * of JSON is printed.
 *
 * `timing ROUTE PACKAGE_ROOT MODE OFFSET` runs callers/timing.php once. The
 * offset rotates the order of its cases.
 *
 * `lifecycle ROUTE PACKAGE_ROOT MODE BATCHES WIDE` runs callers/lifecycle.php
 * one phase at a time, and reads the memory of the Wasm instance and of the
 * Node process between the phases. BATCHES is the length of its growth
 * series, in batches of 500 rounds. WIDE says how often it opens and closes
 * the widest tree.
 *
 * `control` runs callers/control.php the same way, in a PHP that has no
 * package.
 *
 * MODE startup names both extensions in php.ini. MODE dl registers them for
 * dl(). Start Node with --expose-gc, so that a memory reading follows a
 * collection.
 *
 * PHP's own memory functions answer zero in this PHP, and php-wasm hands out
 * no handle on the allocator. So this host notes the first Wasm instance
 * that Node creates, which is PHP itself, and asks its exported sbrk and
 * mallinfo. Nothing about the instance is changed.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [kind, route, packageRoot, mode, number, passes] = process.argv.slice(2);
assert.ok(["timing", "lifecycle", "control"].includes(kind));
assert.ok(kind === "control" || ["startup", "dl"].includes(mode));
assert.equal(typeof globalThis.gc, "function", "start Node with --expose-gc");
const here = import.meta.dirname;
const host = resolve(process.env.PHP_WASM ?? "node_modules/php-wasm");

// Keep the exports of the first Wasm instance: the PHP main module.
const instantiate = WebAssembly.instantiate;
let main = null;
WebAssembly.instantiate = async (...args) => {
	const result = await instantiate(...args);
	main ??= (result.instance ?? result).exports;
	return result;
};

/**
 * What the Node process and the Wasm instance hold now, in bytes. `wasm` is
 * the size of the linear memory. `wasmBreak` is the end of the heap inside
 * it, which never moves back. `wasmInUse` and `wasmFree` are the allocator's
 * own count of the heap it has handed out and of the heap it holds back.
 *
 * @param instance - The Emscripten module, or null once it was dropped.
 */
const memory = instance => {
	globalThis.gc();
	const { rss, heapUsed, external, arrayBuffers } = process.memoryUsage();
	const node = { rss, heapUsed, external, arrayBuffers };
	if(!instance) return { ...node, wasm: null, wasmBreak: null, wasmInUse: null, wasmFree: null };
	// A struct mallinfo is ten ints. The eighth is uordblks, the ninth fordblks.
	const block = instance._malloc(40);
	main.mallinfo(block);
	const [inUse, free] = new Uint32Array(instance.HEAPU8.buffer, block + 28, 2);
	instance._free(block);
	return { ...node, wasm: instance.HEAPU8.byteLength, wasmBreak: main.sbrk(0) >>> 0, wasmInUse: inUse, wasmFree: free };
};

// The modules to register. The control has none.
const options = { version: "8.4" };
let pkg = null;
if(kind !== "control")
{
	pkg = resolve(packageRoot);
	const libraries = readdirSync(join(pkg, "lib")).sort();
	const extensions = libraries.filter(name => name.startsWith("php8.4-vo_"));
	assert.deepEqual([libraries.length, extensions.length], [4, 2]);
	const startup = mode === "startup";
	const lib = (name, ini) => ({ name, url: pathToFileURL(join(pkg, "lib", name)).href, ini });
	options.sharedLibs = libraries.filter(name => startup || !extensions.includes(name)).map(name => lib(name, extensions.includes(name)));
	options.dynamicLibs = startup ? [] : extensions.map(name => lib(name, false));
}

const before = memory(null);
const began = process.hrtime.bigint();
const { PhpNode } = await import(pathToFileURL(join(host, "PhpNode.mjs")).href);
let php = new PhpNode(options);
let stdout = "";
php.addEventListener("output", event => {
	for(const part of event.detail) stdout += part;
});
let instance = await php.binary;
const engine = Number(process.hrtime.bigint() - began);
await php.mkdir("/vo");
await php.mkdir("/vo/php");
await php.writeFile(`/vo/php/${kind}.php`, readFileSync(join(here, `callers/${kind}.php`)));
if(pkg)
{
	await php.mkdir("/vo/package");
	await php.mkdir("/vo/package/include");
	for(const name of readdirSync(join(pkg, "include"))) await php.writeFile(`/vo/package/include/${name}`, readFileSync(join(pkg, "include", name)));
	await php.writeFile("/vo/php/Vo.php", readFileSync(join(here, "../php-wasm/client/Vo.php")));
}

/**
 * Print the record and end the process once all of it is written. A record
 * is longer than one pipe write, and an exit right away would cut it short.
 *
 * @param record - What this process measured.
 */
const finish = record => {
	process.stdout.write(`${JSON.stringify(record)}\n`, () => process.exit(0));
};

/**
 * Run PHP code and return the last line it printed, parsed.
 *
 * @param code - PHP source without its opening tag.
 * @param what - A name for the run, for the error.
 */
const run = async (code, what) => {
	stdout = "";
	const exit = await php.run(`<?php ${code}`);
	const line = stdout.trim().split("\n").at(-1) ?? "";
	if(exit !== 0 || !line.startsWith("{")) throw new Error(`${what} ended with ${exit}: ${stdout.slice(-500)}`);
	return JSON.parse(line);
};

// One phase of the caller at a time. PHP keeps its variables from one run to
// the next, so the phases share what the first of them created.
const stages = [{ stage: "node", ...before }];

/**
 * Run one phase, note the memory after it, and return what it measured. The
 * caller's file is loaded by the first run of a request and compiled once.
 * A later run compiles one line.
 *
 * @param name - What the caller is asked to do in this run.
 * @param number - Which of several such runs, for the name of the stage.
 */
const phase = async (name, number = "") => {
	const owner = kind === "control" ? "Control" : "Lifecycle";
	const args = kind === "control" ? `'${name}'` : `'/vo/package', '${name}'`;
	const load = `if (!class_exists('${owner}', false)) { require '/vo/php/${kind}.php'; }`;
	const { held, ...measured } = await run(`${load} echo json_encode(${owner}::phase(${args})), "\n";`, name);
	stages.push({ stage: `${name}${number}`, ...memory(instance), ...held });
	return measured;
};

/**
 * Refresh the instance and note the memory after it.
 */
const refresh = async () => {
	await php.refresh();
	stages.push({ stage: "refreshed", ...memory(instance) });
};

/**
 * Let go of the instance and of everything that holds it, with two turns
 * for the collector, and note what the Node process still has.
 */
const drop = async () => {
	php = null;
	instance = null;
	main = null;
	for(let turn = 0; turn < 2; turn++)
	{
		globalThis.gc();
		await new Promise(accept => {
			setTimeout(accept, 200);
		});
	}
	stages.push({ stage: "dropped", ...memory(null) });
};

/**
 * The widest tree, opened and closed this often.
 *
 * @param passes - How often.
 */
const widest = async passes => {
	const measured = [];
	for(let pass = 1; pass <= passes; pass++)
	{
		measured.push(await phase("wide", pass));
		await phase("wideClosed", pass);
	}
	return measured;
};

if(kind === "timing")
{
	const argv = JSON.stringify(["timing", "/vo/package", route, Number(number)]);
	const result = await run(`$argv = json_decode('${argv}', true); require '/vo/php/timing.php';`, "timing");
	finish({ route, mode, node: process.version, engine, ...result });
}
else if(kind === "control")
{
	stages.push({ stage: "started", ...memory(instance) });
	const facts = await phase("php");
	const wide = await widest(2);
	const strings = await phase("strings");
	await phase("stringsDropped");
	await refresh();
	await drop();
	finish({ control: true, node: process.version, engine, ...facts, wide, strings, stages });
}
else
{
	stages.push({ stage: "started", ...memory(instance) });
	const phases = {};
	phases.open = await phase("open");
	await phase("first");
	await phase("warm");
	for(let batch = 1; batch <= Number(number); batch++) await phase("rounds", batch);
	await phase("idle");
	phases.before = await phase("cases", 1);
	phases.failures = (await phase("failures")).recovery;
	phases.after = await phase("cases", 2);
	phases.wide = await widest(Number(passes));
	phases.widest = await phase("widest");
	phases.close = await phase("close");
	await refresh();
	phases.again = await phase("again");
	await drop();
	finish({ route, mode, node: process.version, engine, ...phases, stages });
}
