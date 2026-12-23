#!/usr/bin/env node
/**
 * Check a verified engine image through the CLI before it is published. A pin file names the image.
 * The CLI builds a small project with the Docker backend, which must run that image offline and
 * build no engine. It then builds the project with native Nix, and every output file must match.
 * The three Wasm engines need a prepared runtime or compiler inputs this check does not have, so
 * they are reported as skipped with the reason, never as passed.
 *
 * Usage: node scripts/check-engine-image.mjs --engine OUTPUT --pins PINS --output NEW_DIRECTORY.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { readEngineImagePins } from "../src/build/engine-images.mjs";

const run = promisify(execFile);
const options = new Map();
for(let index = 2; index < process.argv.length; index += 2)
{
	const [name, value] = [process.argv[index], process.argv[index + 1]];
	assert.ok(["--engine", "--pins", "--output"].includes(name) && !options.has(name) && value, `Unknown or repeated ${name}`);
	options.set(name, value);
}
assert.equal(options.size, 3, "Usage: check-engine-image.mjs --engine OUTPUT --pins PINS --output NEW_DIRECTORY");
const engine = options.get("--engine");
const pinsPath = resolve(options.get("--pins"));
const output = resolve(options.get("--output"));

// The targets that select each native engine: one family each, and two families for -full.
const targetsFor = Object.freeze({
	"native-build-engine": ["c"]
	, "native-build-engine-managed": ["rubygems"]
	, "native-build-engine-jvm": ["maven"]
	, "native-build-engine-rust": ["cargo"]
	, "native-build-engine-wit": ["wit-wasi"]
	, "native-build-engine-full": ["rubygems", "cargo"]
});
const skipped = Object.freeze({
	"component-build-engine": "npm packages need the prepared npm runtime"
	, "npm-effects-build-engine": "npm packages need the prepared npm runtime"
	, "php-wasm-build-engine": "PHP-Wasm packages need prepared PHP-Wasm compiler inputs"
});

await mkdir(output);
const report = async value => {
	await writeFile(join(output, "report.json"), `${JSON.stringify({ schemaVersion: 1, engine, ...value }, null, 2)}\n`);
	console.log(JSON.stringify(value));
};
if(Object.hasOwn(skipped, engine))
{
	await report({ status: "skipped", reason: skipped[engine] });
	process.exit(0);
}
const targets = targetsFor[engine];
assert.ok(targets, `No CLI check is defined for ${engine}`);
const pin = (await readEngineImagePins(pinsPath)).images.find(image => image.engine === engine);
assert.ok(pin, `${pinsPath} pins no image for ${engine}`);
const { repository } = await readEngineImagePins(pinsPath);
const reference = `${repository}@${pin.digest}`;

// A small project every native target builds: primitive values and a string.
const project = join(output, "project");
await mkdir(project);
const coordinates = {
	c: { name: "meter", version: "1.0.0" }
	, rubygems: { name: "meter", version: "1.0.0" }
	, maven: { name: "dev.leanbridge:meter", version: "1.0.0" }
	, cargo: { name: "meter", version: "1.0.0" }
	, "wit-wasi": { name: "meter", version: "1.0.0" }
};
await writeFile(join(project, "Meter.lean"), [
	"namespace Meter"
	, "def add (a b : UInt16) : UInt16 := a + b"
	, "def scale (a : UInt16) (by_ : UInt8) : UInt16 := a * by_.toUInt16"
	, "def label (name : String) : String := \"meter:\" ++ name"
	, "end Meter"
	, ""
].join("\n"));
await writeFile(join(project, "lakefile.toml"), "name = \"meter\"\n[[lean_lib]]\nname = \"Meter\"\n");
await writeFile(join(project, "lean-toolchain"), "leanprover/lean4:v4.32.2\n");
await writeFile(join(project, "LICENSE"), "Engine image check fixture.\n");
await writeFile(join(project, "lean-bridge.exports.json"), `${JSON.stringify({
	schemaVersion: 1
	, modules: ["Meter"]
	, exports: ["Meter.add", "Meter.scale", "Meter.label"]
	, targets: Object.fromEntries(targets.map(target => [target, coordinates[target]]))
}, null, 1)}\n`);

const build = async (name, backend) => {
	const directory = join(output, name);
	const environment = { ...process.env, LEAN_BRIDGE_BUILD_BACKEND: backend };
	if(backend === "docker") environment.LEAN_BRIDGE_ENGINE_IMAGE_PINS = pinsPath;
	else delete environment.LEAN_BRIDGE_ENGINE_IMAGE_PINS;
	const started = Date.now();
	const args = [
		"scripts/lean-bridge.mjs", "build", "--project", project
		, ...targets.flatMap(target => ["--target", target])
		, "--output", directory, "--json", "--progress", "none"
	];
	await run(process.execPath, args, { env: environment, maxBuffer: 1 << 26 });
	const identity = JSON.parse(await readFile(join(directory, "builder-identity.json"), "utf8"));
	assert.equal(identity.mode, "isolated", `${name} build was not isolated`);
	assert.deepEqual(identity.definition.outputs, [engine], `${name} build ran ${identity.definition.outputs.join(", ")}`);
	return { directory, seconds: Math.round((Date.now() - started) / 1000) };
};
const docker = await build("docker", "docker");
// The Docker build pulled the pinned image and built neither the builder image nor the engine.
await run("docker", ["image", "inspect", reference]);
const builders = (await run("docker", ["images", "--quiet", "lean-bridge-builder"])).stdout.trim();
assert.equal(builders, "", "The Docker build built the builder image instead of running the pinned engine image");
const nix = await build("nix", "nix");

const files = async root => {
	const found = [];
	const visit = async directory => {
		for(const entry of await readdir(directory, { withFileTypes: true }))
		{
			const path = join(directory, entry.name);
			if(entry.isDirectory()) await visit(path);
			else found.push(relative(root, path));
		}
	};
	await visit(root);
	return found.sort();
};
const dockerFiles = await files(docker.directory);
assert.deepEqual(dockerFiles, await files(nix.directory), "The two builds wrote different files");
for(const path of dockerFiles)
	assert.ok((await readFile(join(docker.directory, path))).equals(await readFile(join(nix.directory, path))), `${path} differs`);
await report({ status: "passed", targets, reference, files: dockerFiles.length
	, dockerSeconds: docker.seconds, nixSeconds: nix.seconds });
