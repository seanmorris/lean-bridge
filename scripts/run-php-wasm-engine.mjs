/**
 * Entry point for the locked PHP-Wasm engine. The flake runs it from an empty environment with
 * its own Lean and its pinned Emscripten 3.1.68, and nothing from the caller's PATH.
 *
 * `--request REQUEST --component SOURCE --output NEW_DIRECTORY [--engine ROOT] [--backend NAME]`
 * builds the PHP-Wasm package of an ordinary or owned Lean project. The request is closed. Before
 * compiling anything the engine checks the Lake capture staged beside the request against the
 * digest the request pins, and recomputes the configuration and source tree hashes from that
 * capture. The PHP-Wasm compiler inputs (the prebuilt runtime and configured PHP
 * headers the installed CLI ships) arrive beside the request and must have the identity it pins.
 * PHP-Wasm with tasks or host imports is not built here yet.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readExportConfiguration } from "../src/analyze/export-configuration.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { openStagedLakeCapture } from "../src/build/lake-dependency-snapshot.mjs";
import { buildPhpWasmProject } from "../src/build/php-wasm-project.mjs";
import { readVerifiedPhpWasmCompilerInputs } from "../src/release/php-wasm-compiler-inputs.mjs";
import { describeComponentEngineFailure, encodeComponentEngineFailure } from "../src/build/component-engine-failure.mjs";

// Any failure, a refusal below included, ends stderr with the one structured line the front door
// decodes, as in the component engine, so the CLI reports its code and message.
process.on("uncaughtException", error => {
	process.stderr.write(describeComponentEngineFailure(error) + encodeComponentEngineFailure(error));
	process.exitCode = 1;
});

// The flake supplies the compiler and Lean. The compiler inputs come only from the request's
// staged copy, so no outer setting may name another source, runtime, or input directory.
for(const name of ["LEAN_BRIDGE_PHP_EMSDK", "LEAN_BRIDGE_LEAN_PREFIX"])
	if(!process.env[name]) throw new Error(`The PHP-Wasm engine needs ${name} from the flake`);
for(const name of ["LEAN_BRIDGE_PHP_INPUTS", "LEAN_BRIDGE_PHP_SOURCE", "LEAN_BRIDGE_PHP_COPIED_RUNTIME", "LEAN_BRIDGE_PHP_LEAN_RUNTIME"])
	if(process.env[name] !== undefined) throw new Error(`The PHP-Wasm engine reads its compiler inputs only from the request, not ${name}`);

const requestKind = "lean-bridge-php-wasm-build-request";
const allowed = new Set(["--request", "--component", "--output", "--engine", "--backend"]);
const flags = new Map();
for(let index = 2; index < process.argv.length; index += 2)
{
	const flag = process.argv[index];
	if(!allowed.has(flag) || !process.argv[index + 1] || flags.has(flag))
		throw new Error("Usage: lean-bridge-php-wasm-engine --request REQUEST --component SOURCE --output NEW_DIRECTORY");
	flags.set(flag, process.argv[index + 1]);
}
for(const required of ["--request", "--component", "--output"])
	if(!flags.has(required)) throw new Error(`The PHP-Wasm engine needs ${required}`);

const request = JSON.parse(await readFile(flags.get("--request"), "utf8"));
const fields = ["configurationSha256", "kind", "lakeSnapshotSha256", "phpWasmInputs", "schemaVersion", "sourceTreeSha256"];
const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
if(!request || typeof request !== "object" || Array.isArray(request)
	|| JSON.stringify(Object.keys(request).sort()) !== JSON.stringify(fields)
	|| request.schemaVersion !== 1 || request.kind !== requestKind
	|| ![request.configurationSha256, request.sourceTreeSha256, request.lakeSnapshotSha256].every(hash)
	|| !request.phpWasmInputs || JSON.stringify(Object.keys(request.phpWasmInputs)) !== JSON.stringify(["identity"])
	|| !hash(request.phpWasmInputs.identity))
	throw new Error("The PHP-Wasm build request must be closed: schemaVersion 1, kind, configurationSha256, sourceTreeSha256, lakeSnapshotSha256 and the compiler input identity");

// The compiler inputs arrive beside the request; they must verify and be the ones pinned.
const inputsRoot = join(dirname(resolve(flags.get("--request"))), "php-wasm-inputs");
const inputs = await readVerifiedPhpWasmCompilerInputs(inputsRoot);
if(inputs.identity !== request.phpWasmInputs.identity)
	throw new Error("The staged PHP-Wasm compiler inputs differ from the ones the build request pinned");

// Build only the source the front door pinned. It staged that capture beside the request, with
// every locked dependency, so a clean checkout without `.lake` builds the same bytes. The checkout
// given as the component must hold the captured root files.
const { snapshot, projectRoot } = await openStagedLakeCapture({
	requestPath: flags.get("--request")
	, expectedSha256: request.lakeSnapshotSha256
	, componentRoot: flags.get("--component")
});
const inventory = await inspectLeanProject(projectRoot);
if(inventory.configurationRecord.sha256 !== request.configurationSha256 || inventory.sourceTreeSha256 !== request.sourceTreeSha256)
	throw new Error("The source given to the PHP-Wasm engine differs from the source the build request pinned");
const record = await readExportConfiguration(projectRoot);
if(record.sha256 !== request.configurationSha256) throw new Error("The export configuration changed after the request was checked");
if(record.configuration.taskExports?.length || record.configuration.asyncIterators?.length || record.configuration.hostImports)
	throw new Error("The PHP-Wasm engine does not build tasks, async iterators, or host imports yet");

const engineRoot = resolve(flags.get("--engine") ?? fileURLToPath(new URL("..", import.meta.url)));
const result = await buildPhpWasmProject({
	projectRoot
	, engineRoot
	, outputRoot: resolve(flags.get("--output"))
	, environment: { ...process.env, LEAN_BRIDGE_PHP_INPUTS: inputsRoot }
	, lakeSnapshot: snapshot
	, onProgress: event => process.stderr.write(`${event.message}\n`)
});
process.stdout.write(`${JSON.stringify({ output: result.output, targets: result.targets })}\n`);
