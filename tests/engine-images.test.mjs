/**
 * Keep the engine image workflow a manual, verified publication of exactly the engines the builder
 * entrypoint runs, and keep the Wasm engines free of the Lean and libuv sources that only their
 * runtime derivations read.
 *
 * @file
 */
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { runDockerComponentEngine } from "../src/build/canonical-build.mjs";
import { engineDefinitionFiles, engineDefinitionSha256, engineImagePinsPath, selectEngineImage } from "../src/build/engine-images.mjs";

const read = path => readFile(path, "utf8");

// The closed engine set the builder entrypoint accepts, in its own order.
const entrypointEngines = source => {
	const match = /^ {4}(component-build-engine\|[^)\n]*)\) ;;$/mu.exec(source);
	assert.ok(match, "the builder entrypoint lists its engine outputs");
	return match[1].split("|");
};

const stepOf = (workflow, name) => {
	const start = workflow.indexOf(`      - name: ${name}\n`);
	assert.ok(start >= 0, name);
	const end = workflow.indexOf("\n      - name: ", start + 1);
	return workflow.slice(start, end < 0 ? undefined : end + 1);
};

/**
 * Check the engine image workflow's publication policy.
 *
 * @param workflow - Complete workflow source.
 * @param engines - The builder entrypoint's engine outputs.
 */
const auditEngineImageWorkflow = (workflow, engines) => {
	// A maintainer starts it; no push, tag, schedule, or other workflow can.
	const triggers = /\non:\n([\s\S]*?)\npermissions:\n/u.exec(workflow);
	assert.ok(triggers);
	assert.deepEqual([...triggers[1].matchAll(/^ {2}([a-z_]+):/gmu)].map(match => match[1])
		, ["workflow_dispatch"]);
	const defaults = /^ {6}engines:\n(?: {8}.*\n)*? {8}default: '(\[.*\])'$/mu.exec(workflow);
	assert.ok(defaults);
	assert.deepEqual(JSON.parse(defaults[1]), engines);
	assert.match(workflow
		, /^ {6}publish:\n {8}description: .+\n {8}required: true\n {8}type: boolean\n {8}default: false$/mu);
	assert.match(workflow, /\npermissions:\n {2}contents: read\n\n/u);
	assert.equal(workflow.split("packages: write").length, 2);
	assert.doesNotMatch(workflow, /continue-on-error|\|\| true|set \+e|pull_request_target/u);
	assert.match(workflow, /^ {10}persist-credentials: false$/mu);

	// The build step accepts only the entrypoint's engines.
	const build = stepOf(workflow, "Build the engine, its image stream, and the pinned skopeo");
	const accepted = /^ {12}([a-z-]+(?:\|[a-z-]+)*)\) ;;$/mu.exec(build);
	assert.ok(accepted);
	assert.deepEqual(accepted[1].split("|"), engines);
	// One skopeo path: the package also has a man output, which once became the program path.
	assert.match(build, /--inputs-from \. nixpkgs#skopeo\.out\)\n {10}test -x "\$skopeo\/bin\/skopeo"\n/u);

	// Two identical streams, then one compression by the pinned skopeo, give the digest.
	const digest = stepOf(workflow, "Stream the image twice and compute its registry digest");
	assert.match(digest, /test "\$first" = "\$second"/u);
	assert.match(digest, /--dest-compress --dest-compress-format gzip/u);
	// skopeo's trust policy rejects every source except the two local ones this job copies from.
	assert.ok(digest.includes("'{\"default\":[{\"type\":\"reject\"}],\"transports\":{\"docker-archive\":{\"\":[{\"type\":\"insecureAcceptAnything\"}]},\"dir\":{\"\":[{\"type\":\"insecureAcceptAnything\"}]}}}'"));
	// Every copy names the policy: the digest step, the loopback push, and the ghcr push.
	assert.equal(workflow.split("\"$SKOPEO\" copy --policy \"$RUNNER_TEMP/policy.json\" ").length - 1, 3);

	// Only the two publish steps run on request, and only the login step sees the token.
	const login = stepOf(workflow, "Log in to ghcr.io");
	const push = stepOf(workflow, "Push the verified image and read it back by digest");
	for(const step of [login, push]) assert.match(step, /^ {8}if: inputs\.publish$/mu);
	assert.equal(workflow.split("secrets.GITHUB_TOKEN").length, 2);
	assert.ok(login.includes("secrets.GITHUB_TOKEN"));
	// The CLI check runs on every start, before any publish step, against a loopback registry.
	const check = stepOf(workflow, "Build through the CLI with the verified image and compare with native Nix");
	assert.doesNotMatch(check, /^ {8}if:/mu);
	assert.ok(workflow.indexOf(check) < workflow.indexOf(login));
	assert.match(check, /--preserve-digests \\\n {12}--digestfile "\$RUNNER_TEMP\/local\.digest" "dir:\$RUNNER_TEMP\/image" "docker:\/\/127\.0\.0\.1:5000\/lean-bridge-engine:\$TAG"\n/u);
	assert.match(check, /test "\$\(cat "\$RUNNER_TEMP\/local\.digest"\)" = "\$DIGEST"/u);
	assert.match(check, /^ {10}node scripts\/check-engine-image\.mjs --engine "\$ENGINE" --pins "\$RUNNER_TEMP\/local-pins\.json" --output "\$RUNNER_TEMP\/cli-check"$/mu);
	// Only the push step names the published repository.
	assert.equal(workflow.split("docker://$repository").length - 1, 2);
	assert.equal(push.split("docker://$repository").length - 1, 2);
	assert.equal(workflow.split("docker://").length - 1, 3);
	assert.match(push, /"\$SKOPEO" copy --policy "\$RUNNER_TEMP\/policy\.json" --authfile "\$RUNNER_TEMP\/auth\.json" --preserve-digests --digestfile /u);
	assert.match(push, /test "\$\(cat "\$RUNNER_TEMP\/pushed\.digest"\)" = "\$DIGEST"/u);
	return true;
};

test("the engine image workflow builds the entrypoint's engines and publishes only verified digests on request", async () => {
	const workflow = await read(".github/workflows/engine-images.yml");
	const engines = entrypointEngines(await read("containers/builder/entrypoint.sh"));
	assert.equal(engines.length, 9);
	assert.equal(auditEngineImageWorkflow(workflow, engines), true);
	const login = stepOf(workflow, "Log in to ghcr.io");
	const push = stepOf(workflow, "Push the verified image and read it back by digest");
	const mutations = [
		workflow.replace("  workflow_dispatch:\n", "  push:\n  workflow_dispatch:\n")
		, workflow.replace("  workflow_dispatch:\n", "  workflow_dispatch:\n  schedule:\n    - cron: \"0 0 * * 0\"\n")
		, workflow.replace(/default: false$/mu, "default: true")
		, workflow.replace(push, push.replace("        if: inputs.publish\n", ""))
		, workflow.replace(login, login.replace("        if: inputs.publish\n", "        if: always()\n"))
		, workflow.replace("permissions:\n  contents: read\n\n", "permissions:\n  contents: read\n  packages: write\n\n")
		, workflow.replace("--preserve-digests --digestfile", "--digestfile")
		, workflow.replace("test \"$first\" = \"$second\"", "echo \"$first $second\"")
		, workflow.replace("          persist-credentials: false\n", "          persist-credentials: true\n")
		, workflow.replace("php-wasm-build-engine) ;;", "php-wasm-build-engine|perl-build-engine) ;;")
		, workflow.replace("\"php-wasm-build-engine\"]'", "\"php-wasm-build-engine\", \"perl-build-engine\"]'")
		, workflow.replace("          set -euo pipefail\n", "          set -euo pipefail\n          false || true\n")
		, workflow.replace("nixpkgs#skopeo.out", "nixpkgs#skopeo")
		, workflow.replace("      - name: Build through the CLI with the verified image and compare with native Nix\n"
			, "      - name: Build through the CLI with the verified image and compare with native Nix\n        if: inputs.publish == false\n")
		, workflow.replace(/^ {10}node scripts\/check-engine-image\.mjs .*\n/mu, "")
		, workflow.replace("{\"default\":[{\"type\":\"reject\"}]", "{\"default\":[{\"type\":\"insecureAcceptAnything\"}]")
	];
	for(const [index, changed] of mutations.entries())
	{
		assert.notEqual(changed, workflow, `mutation ${index}`);
		assert.throws(() => auditEngineImageWorkflow(changed, engines), undefined, `mutation ${index}`);
	}
});

test("the flake builds one layered image for each engine the builder entrypoint runs", async () => {
	const engines = entrypointEngines(await read("containers/builder/entrypoint.sh"));
	const flake = await read("flake.nix");
	const images = /engineImages = [\s\S]*?getAttrs \[([\s\S]*?)\] x86WasmPackages;/u.exec(flake);
	assert.ok(images);
	assert.deepEqual([...images[1].matchAll(/"([a-z-]+)"/gu)].map(match => match[1]), engines);
	assert.match(flake, /\n {8}portablePackages \/\/ x86WasmPackages \/\/ engineImages\);\n/u);
	const definition = await read("nix/engine-images.nix");
	// The image holds busybox, the entrypoint, and the engine's own closure, nothing else.
	assert.match(definition, /^ {4}contents = \[ pkgs\.busybox builder engine \];$/mu);
	assert.match(definition, /"LEAN_BRIDGE_ENGINE_PROGRAM=\$\{pkgs\.lib\.getExe engine\}"/u);
	assert.match(definition, /"LEAN_BRIDGE_ENGINE_OUTPUT=\$\{output\}"/u);
	assert.match(definition, /nameValuePair "\$\{output\}-image"/u);
});

test("the Wasm engine launchers carry no Lean or libuv source tree", async () => {
	const flake = await read("flake.nix");
	const block = start => {
		const index = flake.indexOf(start);
		assert.ok(index >= 0, start);
		return flake.slice(index, flake.indexOf("\n          };\n", index));
	};
	const launchers = [block("          component-build-engine = pkgs.writeShellApplication {")
		, block("          npm-effects-build-engine = let")];
	for(const launcher of launchers)
	{
		assert.match(launcher, /LEAN_WASM_HOST_LEAN_PREFIX=/u);
		assert.doesNotMatch(launcher, /LEAN_WASM_LEAN_SOURCE|LEAN_WASM_LIBUV_SOURCE|leanSource|libuvSource/u);
	}
});

const pinsFor = (definition, images = {}) => ({
	schemaVersion: 1
	, kind: "lean-bridge-engine-images"
	, repository: "ghcr.io/seanmorris/lean-bridge-engine"
	, images: Object.entries(images).map(([engine, digit]) => ({
		engine
		, engineDefinitionSha256: definition
		, enginePath: `/nix/store/${"a".repeat(32)}-lean-bridge-${engine}`
		, digest: `sha256:${digit.repeat(64)}`
	}))
});

const withPins = async (pins, use) => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-engine-pins-"));
	try
	{
		const path = join(root, "engine-images.json");
		await writeFile(path, typeof pins === "string" ? pins : JSON.stringify(pins));
		return await use(path, root);
	} finally
	{
		await rm(root, { recursive: true, force: true });
	}
};

test("the engine definition covers every engine input, ships in the CLI package, and excludes the pins", async () => {
	const files = await engineDefinitionFiles(".");
	const packaged = new Set(JSON.parse(await read("config/cli-package.v1.json")).files);
	const required = [
		"flake.nix", "flake.lock", "containers/builder/entrypoint.sh"
		, "nix/engine-images.nix", "nix/wasm-toolchain.nix"
		, "nix/php-wasm-toolchain.nix", "src/backends/rust/dependencies.lock"
	];
	for(const path of required) assert.ok(files.includes(path), path);
	for(const boundary of files.filter(path => /^nix\/.+-source-boundary\.json$/u.test(path)))
		for(const path of JSON.parse(await read(boundary)).includedFiles) assert.ok(files.includes(path), `${boundary}: ${path}`);
	// An installed CLI hashes its own files, so every definition file must ship with it.
	assert.deepEqual(files.filter(path => !packaged.has(path)), []);
	assert.ok(packaged.has(engineImagePinsPath));
	// Pinning an image must never change the engine it pins.
	assert.ok(!files.includes(engineImagePinsPath));
	// Two engines load the policy module, so they carry its engine image helper too.
	for(const boundary of ["nix/npm-effects-engine-source-boundary.json", "nix/php-wasm-engine-source-boundary.json"])
	{
		const included = JSON.parse(await read(boundary)).includedFiles;
		assert.ok(included.includes("src/build/canonical-build.mjs") && included.includes("src/build/engine-images.mjs"), boundary);
	}
});

test("the engine definition hash moves with any engine input and not with the pins", async () => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-engine-definition-"));
	try
	{
		const base = join(root, "base");
		for(const path of [...await engineDefinitionFiles("."), engineImagePinsPath])
		{
			await mkdir(join(base, dirname(path)), { recursive: true });
			await cp(path, join(base, path));
		}
		assert.equal(await engineDefinitionSha256(base), await engineDefinitionSha256("."));
		const pinned = join(root, "pinned");
		await cp(base, pinned, { recursive: true });
		await writeFile(join(pinned, engineImagePinsPath), JSON.stringify(pinsFor("0".repeat(64), { "php-wasm-build-engine": "1" })));
		assert.equal(await engineDefinitionSha256(pinned), await engineDefinitionSha256(base));
		const edited = join(root, "edited");
		await cp(base, edited, { recursive: true });
		await writeFile(join(edited, "src/build/engine-images.mjs"), `${await read("src/build/engine-images.mjs")}\n`);
		assert.notEqual(await engineDefinitionSha256(edited), await engineDefinitionSha256(base));
	} finally
	{
		await rm(root, { recursive: true, force: true });
	}
});

test("a pinned engine image is chosen only for this engine definition and engine", async () => {
	const definition = await engineDefinitionSha256(".");
	const select = (environment, engineOutput = "npm-effects-build-engine") =>
		selectEngineImage({ engineRoot: ".", engineOutput, environment });
	// The shipped pins name no image yet, so every engine builds.
	assert.equal(await select({}), null);
	await withPins(pinsFor(definition, { "npm-effects-build-engine": "2" }), async path => {
		assert.deepEqual({ ...await select({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path }) }, {
			engine: "npm-effects-build-engine"
			, enginePath: `/nix/store/${"a".repeat(32)}-lean-bridge-npm-effects-build-engine`
			, digest: `sha256:${"2".repeat(64)}`
			, reference: `ghcr.io/seanmorris/lean-bridge-engine@sha256:${"2".repeat(64)}`
		});
		assert.equal(await select({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path }, "php-wasm-build-engine"), null);
		assert.equal(await select({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path, LEAN_BRIDGE_ENGINE_IMAGES: "off" }), null);
		await assert.rejects(select({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path, LEAN_BRIDGE_ENGINE_IMAGES: "always" })
			, { code: "invalid-engine-images-setting" });
	});
	await withPins(pinsFor("f".repeat(64), { "npm-effects-build-engine": "2" }), async path => {
		assert.equal(await select({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path }), null);
	});
	const malformed = [
		"not json"
		, { ...pinsFor(definition), extra: true }
		, { ...pinsFor(definition), repository: "ghcr.io/seanmorris/lean-bridge-engine:latest" }
		, pinsFor(definition, { "npm-effects-build-engine": "x" })
		, { ...pinsFor(definition), images: [...pinsFor(definition, { "npm-effects-build-engine": "2" }).images
			, ...pinsFor(definition, { "npm-effects-build-engine": "3" }).images] }
	];
	for(const [index, pins] of malformed.entries())
		await withPins(pins, path => assert.rejects(select({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path })
			, { code: "invalid-engine-image-pins" }, `malformed pins ${index}`));
});

test("the Docker transport runs a matching pinned image offline and otherwise builds the engine", async () => {
	const definition = await engineDefinitionSha256(".");
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-engine-transport-"));
	try
	{
		await mkdir(join(root, "component"));
		await mkdir(join(root, "request"));
		await writeFile(join(root, "request/request.json"), "{}");
		const run = async environment => {
			const calls = [];
			await runDockerComponentEngine({
				engineRoot: "."
				, inputRoot: join(root, "component")
				, requestPath: join(root, "request/request.json")
				, outputRoot: join(root, "output/execution")
				, selection: { command: "docker", available: { nix: { available: false } } }
				, runner: { capture: async command => {
					calls.push(command);
					return { stdout: "", stderr: "" };
				} }
				, environment
				, cache: { policy: "auto", directory: null }
				, engineOutput: "npm-effects-build-engine"
			});
			return calls;
		};
		await withPins(pinsFor(definition, { "npm-effects-build-engine": "4" }), async path => {
			const calls = await run({ LEAN_BRIDGE_ENGINE_IMAGE_PINS: path });
			assert.equal(calls.length, 1);
			const { command, args } = calls[0];
			assert.equal(command, "docker");
			assert.deepEqual(args.slice(0, 9), ["run", "--rm", "--pull", "missing", "--platform", "linux/amd64", "--network", "none", "--mount"]);
			assert.deepEqual(args.slice(-2), [`ghcr.io/seanmorris/lean-bridge-engine@sha256:${"4".repeat(64)}`, "component"]);
			// The image names its own engine program and output; no host closure is mounted.
			assert.ok(!args.some(arg => /LEAN_BRIDGE_ENGINE_(?:PROGRAM|OUTPUT)=|target=\/nix\/store/u.test(arg)));
			assert.equal(args.filter(arg => arg === "--mount").length, 4);
			assert.ok(args.includes(`LEAN_BRIDGE_REQUEST=/workspace/request/request.json`));
		});
		const builder = `lean-bridge-builder@sha256:${"5".repeat(64)}`;
		const built = await run({ LEAN_BRIDGE_ENGINE_IMAGES: "off", LEAN_BRIDGE_BUILDER_IMAGE: builder });
		assert.equal(built.length, 1);
		assert.deepEqual(built[0].args.slice(0, 6), ["run", "--rm", "--platform", "linux/amd64", "--network", "bridge"]);
		assert.ok(built[0].args.includes("LEAN_BRIDGE_ENGINE_OUTPUT=npm-effects-build-engine"));
		assert.deepEqual(built[0].args.slice(-2), [builder, "component"]);
	} finally
	{
		await rm(root, { recursive: true, force: true });
	}
});
