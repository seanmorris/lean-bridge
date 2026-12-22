/**
 * Entry point for the locked npm effects engine. The flake runs it from an empty environment
 * with its own Lean, Emscripten, and component runtime, and nothing from the caller's PATH.
 *
 * `--request REQUEST --component SOURCE --output NEW_DIRECTORY [--engine ROOT] [--backend NAME]`
 * builds the npm package of a project with synchronous IO or host imports. The request is
 * closed, and the engine recomputes the configuration, source tree, and Lake snapshot hashes it
 * names before compiling anything. Threaded tasks are not built here yet.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readExportConfiguration } from "../src/analyze/export-configuration.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { prepareLakeDependencySnapshot } from "../src/build/lake-dependency-snapshot.mjs";
import { processBuildRunner } from "../src/build/process-runner.mjs";
import { buildJavaScriptIOProject } from "../src/build/javascript-wasm-io-project.mjs";
import { resolveBuildPolicy } from "../src/build/canonical-build.mjs";

const requestKind = "lean-bridge-npm-effects-build-request";
const allowed = new Set(["--request", "--component", "--output", "--engine", "--backend"]);
const flags = new Map();
for(let index = 2; index < process.argv.length; index += 2)
{
	const flag = process.argv[index];
	if(!allowed.has(flag) || !process.argv[index + 1] || flags.has(flag))
		throw new Error("Usage: lean-bridge-npm-effects-engine --request REQUEST --component SOURCE --output NEW_DIRECTORY");
	flags.set(flag, process.argv[index + 1]);
}
for(const required of ["--request", "--component", "--output"])
	if(!flags.has(required)) throw new Error(`The npm effects engine needs ${required}`);

const request = JSON.parse(await readFile(flags.get("--request"), "utf8"));
const fields = ["configurationSha256", "kind", "lakeSnapshotSha256", "schemaVersion", "sourceTreeSha256"];
if(!request || typeof request !== "object" || Array.isArray(request)
	|| JSON.stringify(Object.keys(request).sort()) !== JSON.stringify(fields)
	|| request.schemaVersion !== 1 || request.kind !== requestKind
	|| ![request.configurationSha256, request.sourceTreeSha256, request.lakeSnapshotSha256].every(value => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value)))
	throw new Error("The npm effects build request must be closed: schemaVersion 1, kind, configurationSha256, sourceTreeSha256 and lakeSnapshotSha256");

const projectRoot = resolve(flags.get("--component"));
// Build only the source the front door pinned: the read-only copy must hash the same here.
const inventory = await inspectLeanProject(projectRoot);
const snapshot = await prepareLakeDependencySnapshot({ projectRoot, includeProject: true, allowMissingLock: true });
if(inventory.configurationRecord.sha256 !== request.configurationSha256 || inventory.sourceTreeSha256 !== request.sourceTreeSha256
	|| snapshot.sha256 !== request.lakeSnapshotSha256)
	throw new Error("The source given to the npm effects engine differs from the source the build request pinned");
const record = await readExportConfiguration(projectRoot);
if(record.sha256 !== request.configurationSha256) throw new Error("The export configuration changed after the request was checked");
if(record.configuration.taskExports?.length || record.configuration.asyncIterators?.length)
	throw new Error("The npm effects engine does not build threaded tasks yet");

// Inside the engine the only tools are the engine's own, so its host route is the locked build.
const policy = resolveBuildPolicy({ environment: { LEAN_BRIDGE_BUILD_BACKEND: "host" }, routes: ["npm-effects"] });
const engineRoot = resolve(flags.get("--engine") ?? fileURLToPath(new URL("..", import.meta.url)));
const result = await buildJavaScriptIOProject({
	projectRoot
	, engineRoot
	, outputRoot: resolve(flags.get("--output"))
	, environment: process.env
	, runner: processBuildRunner
	, cache: { policy: "off", directory: null }
	, record
	, threaded: false
	, lakeSnapshot: snapshot
	, policy
	, onProgress: event => process.stderr.write(`${event.message}\n`)
});
process.stdout.write(`${JSON.stringify({ output: result.output, profile: result.profile, packages: result.packages })}\n`);
