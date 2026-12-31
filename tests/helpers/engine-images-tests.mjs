/**
 * Keep the engine image workflow a read-only qualification of exactly the engines the builder
 * entrypoint runs, and keep the Wasm engines free of the Lean and libuv sources that only their
 * runtime derivations read.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { qualify, browserEngines, engineOutputs, expectedClients, scenarios, stages } from "../../scripts/lib/engine-acceptance.mjs";
import { prepareEngineProject } from "../../scripts/lib/engine-consumers.mjs";
import { approvedQualification, importPins } from "../../scripts/lib/engine-promotion.mjs";
import { createDiagnostic, describeFailure, failedCommandLog } from "../../scripts/lib/engine-failure.mjs";
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { readExportConfiguration } from "../../src/analyze/export-configuration.mjs";
import { runDockerComponentEngine } from "../../src/build/canonical-build.mjs";
import { imageEngines, engineDefinitionFiles, engineDefinitionSha256, engineImagePinsPath, selectEngineImage } from "../../src/build/engine-images.mjs";
import { processBuildRunner } from "../../src/build/process-runner.mjs";

const read = path => readFile(path, "utf8");

// The closed engine set the builder entrypoint accepts, in its own order.
const entrypointEngines = source => {
	const match = /^ {4}(component-build-engine\|[^)\n]*)\) ;;$/mu.exec(source);
	assert.ok(match, "the builder entrypoint lists its engine outputs");
	return match[1].split("|");
};

const audit = workflow=>{
	assert.match(workflow,/\npermissions:\n {2}contents: read\n\n/u);
	assert.doesNotMatch(workflow,/packages:|secrets\.|continue-on-error|\sinputs\.|ghcr\.io|pull_request|workflow_run|\|\| true/u);
	for(const requirement of [
		"branches: [codex/locked-engines-2523, codex/owned-publication-qualification]"
		, "needs: [prepare, first]"
		, "steps: *qualification"
		, "nix build --no-link --rebuild"
		, "test \"$checked\" -gt 0"
		, 'test "$first" = "$second"'
		, "--preserve-digests",'test "$(cat "$RUNNER_TEMP/local.digest")" = "$DIGEST"'
		, "node scripts/check-engine-image.mjs"
		, "node scripts/qualify-engine-images.mjs"
		, 'test "$RESULTS" = success,success,success',"if: always()"
	]) assert.ok(workflow.includes(requirement),requirement);
};

test("qualification projects declare the license whose terms ship in their source", async t => {
	const root = await mkdtemp(join(tmpdir(), "engine-fixtures-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const terms = await read("LICENSE");
	assert.match(terms, /^MIT License/u);
	for(const engine of [...stages.A, "mixed"])
		for(const [scenario, targets] of scenarios(engine))
		{
			const path = join(root, scenario);
			await prepareEngineProject(path, scenario, targets);
			const { configuration } = await readExportConfiguration(path);
			assert.equal(configuration.package.license, "MIT", scenario);
			assert.equal(await read(join(path, "LICENSE")), terms, scenario);
			if(scenario === "streams") assert.equal(configuration.targets.npm.name, "@example/lean-jobs");
		}
});

test("engine qualification cannot publish, choose a subset, or skip reproduction",async()=>{
	const workflow=await read(".github/workflows/engine-images.yml");
	audit(workflow);
	for(const needle of ["contents: read","--rebuild","--preserve-digests","scripts/check-engine-image.mjs","steps: *qualification","scripts/qualify-engine-images.mjs"])
		assert.throws(()=>audit(workflow.replace(needle,"")));
	assert.throws(()=>audit(workflow+"\n  packages: write"));
	assert.deepEqual([...imageEngines],entrypointEngines(await read("containers/builder/entrypoint.sh")));
	assert.deepEqual([...stages.A,...stages.B].sort(),[...imageEngines,"mixed"].sort());
	assert.equal(stages.A.length,4);
	const template=await read("containers/engine-images-release.yml.disabled");
	for(const guard of ["github.ref_protected","environment: engine-release","approvedQualification(",".head_sha==env.GITHUB_SHA","--preserve-digests","inspect --no-creds","sha256sum -c -"])
		assert.ok(template.includes(guard),guard);
	assert.ok(template.indexOf("image/manifest.json") < template.indexOf("REGISTRY_TOKEN:"));
});

const hash="b".repeat(64);
const identity={revision: "a".repeat(40),run: "456",cli: hash,definition: hash};
const complete=()=>[...imageEngines,"mixed"].map((engine,index)=>({
	engine
	, identity: {...identity}
	, status: "passed"
	, published: false
	, engineDefinitionSha256: hash
	, streamSha256: hash
	, sourceMs: 5
	, coldPullMs: 4
	, warmInspectMs: 1
	, diskKiB: 16
	, compressedBytes: 1234
	, rebuilt: 2
	, enginePath: "/nix/store/"+"a".repeat(32)+"-"+engine
	, tag: engine+"-"+"a".repeat(32)
	, digest: "sha256:"+String(index).repeat(64)
	, rows: scenarios(engine).map(([scenario,targets])=>({
		scenario
		, targets
		, status: "passed"
		, runs: 2
		, source: identity.revision
		, outputs: engineOutputs(engine)
		, profiles: expectedClients(scenario,targets)
		, browsers: scenario==="copied"?[...browserEngines]:[]
		, transports: ["docker","nix"]
		, installed: ["docker","nix"].map(transport=>({
			transport
			, profiles: expectedClients(scenario,targets)
			, browsers: scenario==="copied"?[...browserEngines]:[]
		}))
		, cleanBuilds: 4
		, refusals: true
		, inventory: hash
		, elapsedMs: [11,12]
		, buildMs: [1,2,3,4]
	}))
}));

test("qualification requires the same CLI, all 17 clients, and real checks in both stages",()=>{
	const output=qualify(complete(),identity);
	assert.equal(output.profiles.length,17);
	assert.equal(output.targets.length,12);
	for(const mutate of [
		r=>r.pop()
		, r=>r.push(r[0])
		, r=>r[0].identity.run="7"
		, r=>r[0].identity.cli="0".repeat(64)
		, r=>r[1].digest=r[0].digest
		, r=>r[1].rebuilt=0
		, r=>r[1].engineDefinitionSha256="1".repeat(64)
		, r=>r[1].rows.pop()
		, r=>r[0].rows[0].profiles.pop()
		, r=>r[0].rows[0].browsers.pop()
		, r=>r[5].rows[0].status="skipped"
		, r=>r[3].rows[0].transports=["docker","docker"]
		, r=>r[0].rows[0].installed.pop()
		, r=>r[0].rows[0].installed[1].profiles.pop()
		, r=>r[0].rows[0].installed[0].transport="nix"
		, r=>r[3].rows.splice(r[3].rows.findIndex(row=>row.scenario==="streams"),1)
		, r=>r[0].rows[0].refusals=false
		, r=>r[0].rows[0].runs=0
		, r=>r.at(-1).rows[0].cleanBuilds=2
	]){
		const copy=structuredClone(complete());
		mutate(copy);
		assert.throws(()=>qualify(copy,identity),undefined,String(mutate));
	}
});

test("the workflow records the image stream hash in the form qualification accepts", async () => {
	const workflow = await read(".github/workflows/engine-images.yml");
	const argument = /--arg stream "([^"]*)"/u.exec(workflow);
	assert.ok(argument, "the observation step passes the stream hash to jq");
	// $first is the sixty-four hexadecimal characters the step cuts from sha256sum.
	assert.ok(workflow.includes('first=$("$IMAGE_PATH" | sha256sum | cut -c1-64)'));
	const recorded = argument[1].replace("$first", "c".repeat(64));
	const reports = complete();
	for(const report of reports) if(report.engine !== "mixed") report.streamSha256 = recorded;
	assert.equal(qualify(reports, identity).profiles.length, 17);
	// The registry digest keeps its prefix and the stream hash has none.
	const prefixed = complete();
	prefixed[0].streamSha256 = "sha256:" + hash;
	assert.throws(() => qualify(prefixed, identity), /did not match the regular expression/u);
});

test("invalid publication records never replace even one pin",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"pin-test-"));
	t.after(()=>rm(dir,{recursive: true,force: true}));
	const path=join(dir,"pins.json"),file=join(dir,"qualification.json");
	const pins=await read(engineImagePinsPath);
	await writeFile(path,pins);
	const output=qualify(complete(),identity);
	await writeFile(file,JSON.stringify(output));
	const approved=createHash("sha256").update(await read(file)).digest("hex");
	await assert.rejects(approvedQualification(file,hash,identity.revision,hash));
	await assert.rejects(approvedQualification(file,approved,"b".repeat(40),hash));
	const qualified=await approvedQualification(file,approved,identity.revision,hash);
	const records=output.reports.slice(0,-1).map(({engine,digest})=>({
		schemaVersion: 1
		, engine
		, approved
		, published: true
		, reference: JSON.parse(pins).repository+"@"+digest
		, readback: digest
	}));
	for(const mutate of [r=>r.pop(),r=>r[1]=r[0],r=>r[0].approved=hash,r=>r[0].published=false,r=>r[0].readback=r[1].readback,r=>r[0].reference="other:latest"])
	{
		const copy=structuredClone(records);
		mutate(copy);
		await assert.rejects(importPins(path,qualified,copy,approved));
		assert.equal(await read(path),pins);
	}
	await importPins(path,qualified,records,approved);
	assert.equal(JSON.parse(await read(path)).images.length,9);
});

test("the flake builds one layered image for each engine the builder entrypoint runs", async () => {
	const engines = entrypointEngines(await read("containers/builder/entrypoint.sh"));
	const flake = await read("flake.nix");
	const images = /engineImages = [\s\S]*?getAttrs \[([\s\S]*?)\] x86WasmPackages;/u.exec(flake);
	assert.ok(images);
	assert.deepEqual([...images[1].matchAll(/"([a-z-]+)"/gu)].map(match => match[1]), engines);
	assert.match(flake, /\n {8}portablePackages \/\/ x86WasmPackages \/\/ engineImages\);\n/u);
	const definition = await read("nix/engine-images.nix");
	// Only the PHP-Wasm compiler needs a conventional interpreter path. Patching the
	// executables would break the runtime's verification of the compiler hashes.
	assert.ok(definition.includes('optionalString (output == "php-wasm-build-engine")'));
	assert.ok(definition.includes("ln -s ${pkgs.glibc}/lib/ld-linux-x86-64.so.2 lib64/ld-linux-x86-64.so.2"));
	assert.ok(flake.includes("LD_LIBRARY_PATH='${pkgs.lib.makeLibraryPath [ pkgs.zlib pkgs.stdenv.cc.cc.lib ]}'"));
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
		const edited = pinned;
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
		const run = async (environment, policy = "use", calls = [], fail = false) => {
			await runDockerComponentEngine({
				engineRoot: "."
				, inputRoot: join(root, "component")
				, requestPath: join(root, "request/request.json")
				, outputRoot: join(root, "output/execution")
				, selection: { command: "docker", available: { nix: { available: false } } }
				, runner: { capture: async command => {
					calls.push(command);
					if(fail || command.args[0] === "build") throw new Error("transport stopped");
					return { stdout: "", stderr: "" };
				} }
				, environment
				, cache: { policy, directory: null }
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
			const trial = { LEAN_BRIDGE_ENGINE_IMAGE_PINS: path };
			for(const policy of ["off", "refresh"])
			{
				const uncached = [];
				await assert.rejects(run(trial, policy, uncached), /transport stopped/u);
				assert.ok(uncached.some(call => call.args.includes("--no-cache")));
				assert.ok(uncached.every(call => !call.args.includes(args.at(-2))));
			}
			await assert.rejects(run({ ...trial, LEAN_BRIDGE_BUILDER_IMAGE: "mutable:latest" })
				, { code: "unpinned-builder-image" });
			const failed = [];
			await assert.rejects(run(trial, "use", failed, true));
			assert.deepEqual(failed, calls);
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

test("native engines isolate Cargo state on both clean builds and resolve the MSBuild user",async ()=>{
	const flake=await read("flake.nix");
	const wrapper=flake.slice(flake.indexOf("mkNativeEngine ="),flake.indexOf("nativeEngineFamilies ="));
	assert.ok(wrapper.includes('work_home=$(mktemp -d "'));
	assert.ok(wrapper.includes("trap 'rm -rf -- \"$work_home\"' EXIT"));
	assert.ok(!wrapper.includes("exec env"));
	assert.ok(flake.includes('cp \'${cargoOfflineConfig}\' "$work_home/cargo-home/config.toml"'));
	const images=await read("nix/engine-images.nix");
	assert.ok(images.includes('[ "native-build-engine-managed" "native-build-engine-full" ]'));
	assert.ok(images.includes("'root:x:0:0:root:/root:/bin/sh' > etc/passwd"));
	assert.ok(images.includes("'root:x:0:' > etc/group"));
});

test("a failed installed client reports its exit status and its own bounded, sanitized output", async t => {
	const work = await mkdtemp(join(tmpdir(), "engine-failure-"));
	t.after(() => rm(work, { recursive: true, force: true }));
	const home = "/private/runner-home";
	const diagnostic = createDiagnostic([[work, "<work>"], [home, "<home>"]], 600);
	// What Cargo prints when an offline build cannot resolve a registry crate,
	// after enough earlier output to overflow the limit, with terminal colors.
	const script = [
		'process.stdout.write("Compiling\\n");'
		, 'process.stderr.write("x".repeat(9000) + "\\n");'
		, 'process.stderr.write("\\u001b[1m\\u001b[31merror\\u001b[0m: no matching package named `num-bigint` found\\r\\n");'
		, `process.stderr.write("required by ${work}/rust/vendor and ${home}/.cargo\\n");`
		, "process.exit(101);"
	].join("");
	// Run it from a file, so the arguments in the report name paths only.
	await writeFile(join(work, "fail.mjs"), script);
	const thrown = await processBuildRunner.capture({
		command: process.execPath
		, args: [join(work, "fail.mjs"), join(work, "argument")]
		, cwd: work
		, env: { PATH: process.env.PATH, LEAN_BRIDGE_PRIVATE_SETTING: "never-print-this" }
	}).then(() => null, error => error);
	assert.equal(thrown?.code, "build-command-failed");
	// The runner's message alone names no cause, which is all the report used to keep.
	assert.doesNotMatch(thrown.message, /num-bigint/u);
	for(const error of [thrown, new Error("Installed client failed", { cause: thrown })])
	{
		const failure = describeFailure(error, diagnostic);
		assert.equal(failure.process.exitCode, 101);
		assert.equal(failure.process.signal, null);
		assert.equal(failure.process.stdout, "Compiling\n");
		assert.match(failure.process.stderr, /error: no matching package named `num-bigint` found\nrequired by <work>\/rust\/vendor and <home>\/\.cargo\n$/u);
		assert.equal(failure.process.args, "<work>/fail.mjs <work>/argument");
		assert.ok(failure.process.stderr.length <= 600);
		// The runner kept all 9,000 characters. The filter cut them here, and the report has to say so.
		assert.deepEqual([failure.process.stdoutTruncated, failure.process.stderrTruncated], [false, true]);
		const text = JSON.stringify(failure);
		for(const hidden of [work, home, "never-print-this", "LEAN_BRIDGE_PRIVATE_SETTING", "\\u001b", "\\r"])
			assert.ok(!text.includes(hidden), hidden);
		const log = failedCommandLog("rust", failure);
		assert.match(log, /^rust: .* ended with exit status 101\n--- stderr \(earlier output dropped\)\n/u);
		assert.match(log, /\n--- stdout\nCompiling\n$/u);
		assert.match(log, /no matching package named `num-bigint` found/u);
	}
	// An error that names no command adds nothing and prints no command block.
	const plain = describeFailure(new Error("differs"), diagnostic);
	assert.deepEqual(plain, { message: "differs", output: "", stderr: "" });
	assert.equal(failedCommandLog("rust", plain), null);
	const killed = describeFailure({ message: "stopped", details: { command: "cargo", args: ["build"], exitCode: null, signal: "SIGKILL", stderr: "", stdout: "", stderrTruncated: true } }, diagnostic);
	assert.match(failedCommandLog("rust", killed), /ended with signal SIGKILL\n--- stderr \(earlier output dropped\)\n\(empty\)/u);
	// Output is cut in two places: by the runner, and by this filter at its own
	// limit. Either cut is reported, for each stream on its own.
	const whole = createDiagnostic([]);
	const run = { command: "cargo", args: ["build"], exitCode: 1, signal: null };
	const describe = (stdout, stderr, cut = {}) => describeFailure({ message: "failed", details: { ...run, stdout, stderr, ...cut } }, whole);
	const flags = failure => [failure.process.stdoutTruncated, failure.process.stderrTruncated];
	const long = describe("o".repeat(3100), "e".repeat(3100));
	assert.deepEqual([long.process.stdout.length, long.process.stderr.length, ...flags(long)], [3000, 3000, true, true]);
	assert.match(failedCommandLog("rust", long), /\n--- stderr \(earlier output dropped\)\ne{3000}\n--- stdout \(earlier output dropped\)\no{3000}$/u);
	const full = describe("o".repeat(3000), "e".repeat(3000));
	assert.deepEqual(flags(full), [false, false]);
	assert.match(failedCommandLog("rust", full), /\n--- stderr\ne{3000}\n--- stdout\no{3000}$/u);
	const oneStream = describe("o".repeat(3001), "e");
	assert.deepEqual(flags(oneStream), [true, false]);
	assert.deepEqual(flags(describe("short", "short", { stderrTruncated: true })), [false, true]);
	// Control codes the filter removes are not lost output.
	const colored = describe("", "\u001b[31m".repeat(40) + "e".repeat(2990));
	assert.deepEqual([colored.process.stderr.length, ...flags(colored)], [2990, false, false]);
	// A filter with no limit of its own leaves the runner's flag as the only source.
	const unfiltered = describeFailure({ message: "failed", details: { command: "cargo", args: [], exitCode: 1, stdout: "o".repeat(9000), stderr: "", stdoutTruncated: false } }, String);
	assert.deepEqual(flags(unfiltered), [false, false]);
	// The hosted check must use this description for every failed row.
	const check = await read("scripts/check-engine-image.mjs");
	assert.ok(check.includes("const failure={...describeFailure(error,diagnostic)"));
	assert.ok(check.includes("const command=failedCommandLog(scenario,failure);"));
});

// The step that gives an installed Rust client its compiler and its crates. It throws unless
// the workflow runs it for exactly the rows that install a Cargo package, in both stages,
// before the installed clients, with the compiler and the Cargo home passed on to them.
const rustClientStep = workflow => {
	const name = "      - name: Install the pinned Rust and fetch the locked crates for the installed client\n";
	const start = workflow.indexOf(name);
	assert.ok(start > 0, "the Rust step exists");
	assert.equal(workflow.indexOf(name, start + 1), -1, "the Rust step appears once");
	const end = workflow.indexOf("\n      - ", start + name.length);
	const step = workflow.slice(start, end + 1);
	// Read the rows from the matrix, so a new Cargo row cannot arrive without the step.
	const rows = [...imageEngines].filter(engine => scenarios(engine).some(([, targets]) => targets.includes("cargo")));
	assert.ok(rows.length > 0);
	assert.ok(step.includes("        if: " + rows.map(engine => `matrix.engine == '${engine}'`).join(" || ") + "\n"), "the step runs for exactly the Cargo rows");
	const lines = [
		"          set -euo pipefail\n"
		, "          bash scripts/bootstrap-rust-ci.sh\n"
		, '          export LEAN_BRIDGE_CARGO="$PWD/.toolchains/rust-1.90.0/bin/cargo" LEAN_BRIDGE_RUSTC="$PWD/.toolchains/rust-1.90.0/bin/rustc" CARGO_HOME="$RUNNER_TEMP/engine-rust-registry"\n'
		, "          node scripts/warm-rust-task-deps.mjs\n"
		, '          printf \'%s\\n\' "LEAN_BRIDGE_CARGO=$LEAN_BRIDGE_CARGO" "LEAN_BRIDGE_RUSTC=$LEAN_BRIDGE_RUSTC" "CARGO_HOME=$CARGO_HOME" >> "$GITHUB_ENV"\n'
	];
	// In this order: the compiler exists before the fetch uses it, and the fetch fills the
	// home the later steps are told about.
	let from = 0;
	for(const line of lines)
	{
		const at = step.indexOf(line, from);
		assert.ok(at >= from, line.trim());
		from = at + line.length;
	}
	assert.ok(workflow.indexOf("    steps: &qualification\n") < start, "the first stage runs the step");
	assert.ok(end < workflow.indexOf("        run: node scripts/check-engine-image.mjs\n"), "the step runs before the installed clients");
	assert.ok(end < workflow.indexOf("    steps: *qualification\n"), "the second stage runs the same steps");
	return step;
};

test("the Cargo rows install the pinned Rust and fetch the locked crates before the installed client", async () => {
	const workflow = await read(".github/workflows/engine-images.yml");
	const step = rustClientStep(workflow);
	const check = "      - name: Run installed clients and compare both clean builds on each transport\n        run: node scripts/check-engine-image.mjs\n";
	assert.ok(workflow.includes(step + check));
	// Each of these changes would bring back an installed client without its compiler or crates.
	const changes = [
		workflow.replace(step, "")
		, workflow.replace(step + check, check + step)
		, workflow.replace(" || matrix.engine == 'native-build-engine-full'\n        run: |\n          set -euo pipefail\n          # The installed Rust", "\n        run: |\n          set -euo pipefail\n          # The installed Rust")
		, workflow.replace("          bash scripts/bootstrap-rust-ci.sh\n", "")
		, workflow.replace("          node scripts/warm-rust-task-deps.mjs\n", "")
		, workflow.replace(' CARGO_HOME="$RUNNER_TEMP/engine-rust-registry"', "")
		, workflow.replace(' "CARGO_HOME=$CARGO_HOME" >> "$GITHUB_ENV"', ' >> "$GITHUB_ENV"')
		, workflow.replace("          node scripts/warm-rust-task-deps.mjs\n", "").replace(check, "          node scripts/warm-rust-task-deps.mjs\n" + check)
	];
	for(const [index, changed] of changes.entries())
	{
		assert.notEqual(changed, workflow, `change ${index} applies`);
		assert.throws(() => rustClientStep(changed), assert.AssertionError, `change ${index} is refused`);
	}

	// What the step relies on in the files it runs.
	const bootstrap = await read("scripts/bootstrap-rust-ci.sh");
	assert.ok(bootstrap.includes("LEAN_BRIDGE_RUST_VERSION=1.90.0\n"));
	assert.ok(bootstrap.includes('LEAN_BRIDGE_RUST_PREFIX="${LEAN_BRIDGE_RUST_PREFIX:-$(pwd)/.toolchains/rust-1.90.0}"\n'));
	assert.match(bootstrap, /\ntest "\$\(sha256sum "\$LEAN_BRIDGE_RUST_DOWNLOAD\/rust\.tar\.xz" \| cut -d ' ' -f 1\)" = [0-9a-f]{64}\n/u);
	const warm = await read("scripts/warm-rust-task-deps.mjs");
	assert.ok(warm.includes('(process.env.LEAN_BRIDGE_CARGO ?? "cargo", ["fetch", "--locked"]'));
	assert.ok(warm.includes('new URL("../src/backends/rust/task-component.lock", import.meta.url)'));
	const client = await read("tests/helpers/native-shop-clients.mjs");
	assert.ok(client.includes('command: process.env.LEAN_BRIDGE_CARGO ?? "cargo", args: ["build", "--offline"]'));
	assert.ok(client.includes('RUSTC: process.env.LEAN_BRIDGE_RUSTC ?? "rustc"'));

	// The generated crate demands two exact versions. The fetch asks for the same two, and
	// the lock it fetches names every crate the generated crate's own lock names.
	const generated = await read("src/backends/rust/copied-values.mjs");
	for(const [crate, version] of [["num-bigint", "0.4.6"], ["sha2", "0.10.9"]])
	{
		assert.ok(generated.includes(`${crate} = "=${version}"\\n`), crate);
		assert.ok(warm.includes(`${crate}="=${version}"\\n`), crate);
	}
	const names = lock => new Set([...lock.matchAll(/^name = "([^"]+)"$/gmu)].map(match => match[1]));
	const fetched = names(await read("src/backends/rust/task-component.lock"));
	const needed = [...names(await read("src/backends/rust/dependencies.lock"))].filter(name => name !== "lean_bridge_generated");
	assert.equal(needed.length, 14);
	for(const name of needed) assert.ok(fetched.has(name), name);
});
