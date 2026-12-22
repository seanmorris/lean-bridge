/**
 * Keep the engine image workflow a manual, verified publication of exactly the engines the builder
 * entrypoint runs, and keep the Wasm engines free of the Lean and libuv sources that only their
 * runtime derivations read.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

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
	assert.equal(workflow.split("\"$SKOPEO\" copy --policy \"$RUNNER_TEMP/policy.json\" ").length - 1, 2);

	// Only the two publish steps run on request, and only the login step sees the token.
	const login = stepOf(workflow, "Log in to ghcr.io");
	const push = stepOf(workflow, "Push the verified image and read it back by digest");
	for(const step of [login, push]) assert.match(step, /^ {8}if: inputs\.publish$/mu);
	assert.equal(workflow.split("secrets.GITHUB_TOKEN").length, 2);
	assert.ok(login.includes("secrets.GITHUB_TOKEN"));
	assert.equal(workflow.split("docker://").length - 1, 2);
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
