/** @file Exercise CI provisioning offline, before any package build. */
import { assertRequiredConsumerJob } from "./required-consumer-job.mjs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { sha256 } from "../../src/capsule/node.mjs";
import { aggregateConsumerMatrix } from "../../scripts/lib/consumer-matrix-report.mjs";
import "./ci-download-tests.mjs";
import "./independent-check-tests.mjs";
import "./isolated-reporter-tests.mjs";

const run = promisify(execFile);
const action = name => resolve(".github/actions", name);
const scratch = async t => {
	const path = await mkdtemp(join(tmpdir(), "ci-provision-"));
	t.after(() => rm(path, { recursive: true, force: true }));
	return path;
};

test("Temurin callers pass the optional repository mirror through the action input", async () => {
	const metadata = await readFile(action("temurin/action.yml"), "utf8");
	assert.ok(metadata.includes("  mirror:\n    required: false\n"));
	assert.ok(metadata.includes("JDK_MIRROR: ${{ inputs.mirror }}"));
	const workflows = ".github/workflows";
	let callers = 0;
	for(const name of await readdir(workflows))
	{
		if(!/\.ya?ml$/u.test(name)) continue;
		const text = await readFile(join(workflows, name), "utf8");
		for(const step of text.split(/^ {6}- /gmu))
		{
			if(!/uses: \S*\/actions\/temurin\s/u.test(step)) continue;
			assert.ok(step.includes("          mirror: ${{ vars.LEAN_BRIDGE_TEMURIN_MIRROR }}\n"), name);
			callers++;
		}
	}
	assert.ok(callers > 0);
});

test("a damaged JDK cache, outage page, and failed mirror cannot reach extraction", async t => {
	const path = await scratch(t);
	const env = {
		PATH: path + ":" + process.env.PATH
		, RUNNER_TEMP: path
		, GITHUB_ENV: join(path, "env")
		, GITHUB_PATH: join(path, "path")
		, JDK_MIRROR: "https://mirror.invalid/temurin"
	};
	const archive = join(path, "temurin-22.tar.gz");
	const source = await readFile(action("temurin/install.sh"), "utf8");
	const digest = "05cd9359dacb1a1730f7c54f57e0fed47942a5292eb56a3a0ee6b13b87457a43";
	assert.ok(source.includes("sha=" + digest + "\n"));
	assert.doesNotMatch(source, /api\.adoptium\.net/u);
	await writeFile(archive, "damaged");
	await writeFile(join(path, "curl"), `#!/bin/bash
echo "\${!#}" >> routes
while [[ "$1" != --output ]]; do shift; done
case "\${!#}" in
  https://mirror.invalid/*) exit 22 ;;
  https://api.github.com/*) echo "fixture" > "$2" ;;
  *) echo "<html>Service offline</html>" > "$2" ;;
esac
`, { mode: 0o755 });
	await writeFile(join(path, "tar"), "#!/bin/bash\necho extracted >> log\nexit 73\n", { mode: 0o755 });
	const request = body => run("bash", ["-c", body], { cwd: path, env });
	await assert.rejects(request(source), /Cannot obtain Temurin/u);
	assert.equal(await readFile(archive, "utf8"), "damaged");
	for(const file of ["log", "env", "path"])
		await assert.rejects(readFile(join(path, file)), { code: "ENOENT" });
	const routes = await readFile(join(path, "routes"), "utf8");
	assert.deepEqual(routes.trim().split("\n").map(url => new URL(url).hostname)
		, ["github.com", "mirror.invalid", "api.github.com"]);
	// Only the fixture digest changes. Exit 73 proves the tar stub was reached.
	const fixture = source.replace(digest, sha256("fixture\n"));
	await assert.rejects(request(fixture), { code: 73 });
	assert.equal(await readFile(archive, "utf8"), "fixture\n");
	await assert.rejects(request(fixture), { code: 73 });
	assert.equal(await readFile(join(path, "routes"), "utf8"), routes + routes);
});

test("PHP-Wasm packages share one runtime while the release builds independently", async () => {
	const source = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	const job = name => source.split("  " + name + ":\n")[1].split(/^ {2}[a-z][a-z-]+:$/mu)[0];
	const runtime = job("php-wasm-runtime");
	assert.ok(runtime.includes("bash scripts/bootstrap-php-wasm-ci.sh --compiler-only"));
	assert.ok(runtime.includes("bash scripts/build-lean-runtime.sh 2>&1 | tee build/php-wasm-runtime.log"));
	assert.ok(runtime.includes("bash .github/actions/php-wasm-runtime/archive.sh pack"));
	assert.ok(runtime.includes("sha256: ${{ steps.pack.outputs.sha256 }}"));
	assert.ok(runtime.includes("name: php-wasm-runtime-${{ github.sha }}"));
	for(const name of ["php-wasm-receivers", "php-wasm-callback-results", "php-wasm-corpus", "php-multi-profile"])
	{
		const body = job(name);
		assert.ok(body.includes("needs: [type-surface-authentication, php-wasm-runtime]"));
		assert.ok(body.includes("      - uses: ./.github/actions/php-wasm-runtime\n        with:\n          sha256: ${{ needs.php-wasm-runtime.outputs.sha256 }}\n"));
		assert.ok(!body.includes("bash scripts/build-lean-runtime.sh"));
	}
	const release = job("php-wasm-consumers");
	assert.ok(!release.includes("uses: ./.github/actions/php-wasm-runtime"));
	assert.ok(release.includes("bash scripts/build-lean-runtime.sh"));
});

test("PHP-Wasm consumers verify this run's target archives before extraction", async t => {
	const path = await scratch(t), producer = join(path, "producer"), consumer = join(path, "consumer");
	const env = { ...process.env, RUNNER_TEMP: path, GITHUB_OUTPUT: join(path, "outputs") };
	const invoke = (cwd, command, digest) => run("bash", [action("php-wasm-runtime/archive.sh"), command]
		, { cwd, env: { ...env, PHP_RUNTIME_SHA256: digest } });
	for(const root of [producer, consumer])
	{
		await mkdir(root);
		for(const dir of ["scripts", "patches"]) await symlink(resolve(dir), join(root, dir));
	}
	const { stdout } = await run("bash", ["-c", 'export LEAN_WASM_PROJECT_ROOT="$PWD" LEAN_WASM_RUNTIME_PROFILE=browser LEAN_WASM_RUNTIME_VARIANT=php-wasm-3.1.68; source scripts/lean-runtime-config.sh; echo "$LEAN_WASM_RUNTIME_BUILD_ID $LEAN_WASM_LEAN_COMMIT $LEAN_WASM_PATCH_SET_SHA"'], { cwd: producer });
	const [id, commit, patches] = stdout.trim().split(" ");
	const target = join("build/lean-runtime", id);
	const stamp = join(producer, target, "source/.lean-wasm-patched");
	const files = ["source/LICENSE", "source/src/include/lean.h"
		, "cmake/include/lean/version.h", "cmake/libuv/src/libuv/include/uv.h"
		, "cmake/lib/lean/libInit.a", "cmake/lib/lean/libleanrt.a"];
	for(const name of files)
	{
		const file = join(producer, target, name);
		await mkdir(join(file, ".."), { recursive: true });
		await writeFile(file, name);
	}
	await writeFile(join(producer, "build/php-wasm-runtime.log"), "built");
	await writeFile(stamp, "wrong patch set");
	await assert.rejects(invoke(producer, "pack"));
	await writeFile(stamp, `${commit} ${patches} browser\n`);
	await invoke(producer, "pack");
	const digest = (await readFile(env.GITHUB_OUTPUT, "utf8")).trim().split("=")[1];
	for(const wrong of ["", "0".repeat(64), digest + "\n"])
		await assert.rejects(invoke(consumer, "restore", wrong));
	await assert.rejects(readFile(join(consumer, "build/php-wasm-runtime.log")), { code: "ENOENT" });
	await invoke(consumer, "restore", digest);
	assert.equal(await readFile(join(consumer, "build/php-wasm-runtime.log"), "utf8"), "built");
	await assert.rejects(invoke(consumer, "restore", digest));
});

test("Fin and combined retries consume only the sealed runtime from the producer", async t => {
	const path = await scratch(t);
	const producer = join(path, "producer"), consumer = join(path, "consumer");
	const runtime = "build/consumer-ci-runtime";
	const files = ["lazy/main.mjs", "lazy/main.wasm", "audit/artifact-manifest.json"];
	const env = { ...process.env, RUNNER_TEMP: path, GITHUB_OUTPUT: join(path, "outputs") };
	const invoke = (cwd, command, digest) => run("bash", [action("projection-runtime/archive.sh"), command]
		, { cwd, env: { ...env, RUNTIME_SHA256: digest } });
	await mkdir(consumer);
	for(const name of ["lazy", "audit"])
		await mkdir(join(producer, runtime, name), { recursive: true });
	await assert.rejects(invoke(producer, "pack"));
	for(const name of files) await writeFile(join(producer, runtime, name), name);
	await invoke(producer, "pack");
	const digest = (await readFile(env.GITHUB_OUTPUT, "utf8")).trim().split("=")[1];
	assert.match(digest, /^[0-9a-f]{64}$/u);
	for(const wrong of ["", "0".repeat(64), digest + "\n"])
		await assert.rejects(invoke(consumer, "restore", wrong));
	await invoke(consumer, "restore", digest);
	for(const name of files)
		assert.equal(await readFile(join(consumer, runtime, name), "utf8"), name);
	await assert.rejects(invoke(consumer, "restore", digest));
});

test("the combined projection and both Fin modes require this run's verified inputs", async () => {
	const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	const job = id => workflow.split("\n  " + id + ":\n")[1].split(/^ {2}[\w-]+:\n/mu)[0];
	const summary = job("support-summary");
	for(const id of ["projection-runtime", "combined-native-projection", "reviewed-fin-wasm-entry"])
	{
		assert.ok(summary.includes("      - " + id + "\n"), id);
		assertRequiredConsumerJob(job(id), id);
	}
	assert.ok(summary.includes("if: needs.projection-runtime.result != 'success' || needs.combined-native-projection.result != 'success'\n        run: exit 1"));
	assert.ok(job("projection-runtime").includes("sha256: ${{ steps.pack.outputs.sha256 }}"));
	assert.ok(job("projection-runtime").includes("name: projection-runtime-${{ github.sha }}"));
	for(const id of ["combined-native-projection", "reviewed-fin-wasm-entry"])
	{
		const body = job(id);
		assert.ok(body.includes("needs: [type-surface-authentication, projection-runtime]"));
		assert.ok(body.includes("uses: ./.github/actions/projection-runtime\n        with:\n          sha256: ${{ needs.projection-runtime.outputs.sha256 }}"));
		assert.doesNotMatch(body, /universal-core-artifacts/u);
	}
	assert.match(job("reviewed-fin-wasm-entry"), /mode: \[original, probe\]/u);
	const native = job("combined-native-projection");
	for(const token of ["actions/temurin", "setup-dotnet", "setup-ruby", "kotlin: 'true'", "wasmtime: 'true'"])
		assert.ok(native.includes(token) && native.indexOf(token) < native.indexOf("nix build"), token);
});

test("npm publication uses the authenticated runtime and keeps all four gates mandatory", async () => {
	const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	const job = id => workflow.split("\n  " + id + ":\n")[1].split(/^ {2}[\w-]+:\n/mu)[0];
	const publication = job("npm-publication");
	assert.ok(publication.includes("needs: [type-surface-authentication, projection-runtime]"));
	assert.doesNotMatch(publication, /continue-on-error:|^ +if:|set \+e|\|\| true|universal-core-artifacts/mu);
	const restore = publication.indexOf("sha256: ${{ needs.projection-runtime.outputs.sha256 }}");
	const engine = publication.indexOf("nix build .#component-build-engine --out-link build/locked-lake-engine");
	assert.ok(restore >= 0 && restore < engine);
	for(const flag of ["LAKE_WASM_TEST", "LAKE_GENERATED_PACKAGES_TEST"])
		assert.ok(publication.includes('LEAN_BRIDGE_' + flag + ': "1"'));
	for(const command of [
		"node --test tests/component-publication.test.mjs"
		, "node --test tests/lake-wasm.test.mjs"
		, "node --test tests/unlocked-component.test.mjs"
		, "node --test --test-name-pattern='npm releases|publication dry run' tests/lake-generated-packages.test.mjs"
	]) {
		assert.ok(publication.indexOf("          " + command + "\n") > engine, command);
		assert.equal(workflow.split(command + "\n").length, 2, command);
	}
	const summary = job("support-summary");
	assert.ok(summary.includes("      - npm-publication\n"));
	assert.ok(summary.includes("if: needs.npm-publication.result != 'success'\n        run: exit 1"));
});

test("a split gate cannot leave its consumer rows green or falsify installation facts", async () => {
	const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	const summary = workflow.split("\n  support-summary:\n")[1];
	const ids = [...summary.matchAll(/^ {6}- ([\w-]+)$/gmu)].map(match => match[1]);
	const jobs = [...workflow.split("\njobs:\n")[1].matchAll(/^ {2}([\w-]+):$/gmu)]
		.map(match => match[1]).filter(id => id !== "support-summary");
	assert.deepEqual(ids.toSorted(), jobs.toSorted(), "Every upstream job must report its outcome exactly once");
	const passed = Object.fromEntries(ids.map(id => [id, {result: "success"}]));
	const targets = ["node-javascript", "node-typescript", "dotnet", "jvm"];
	const rows = targets.map(consumer => ({
		consumer
		, testResult: "passed"
		, packageInstallation: true
		, realLeanExecution: true
	}));
	const report = context => aggregateConsumerMatrix({consumers: rows, result: "passed"},
		workflow, JSON.stringify(context), "a".repeat(40), {});
	assert.ok(report(passed).complete);
	for(const [id, affected] of [
		["npm-publication", ["node-javascript", "node-typescript"]]
		, ["owned-dotnet-values", ["dotnet"]]
	]) {
		assert.ok(summary.includes("if: needs." + id + ".result != 'success'\n        run: exit 1"));
		for(const result of ["failure", "cancelled", "skipped", undefined])
		{
			const bad = report({...passed, [id]: result ? {result} : undefined});
			assert.equal(bad.complete, false);
			assert.equal(bad.jobs[id], result ?? "missing");
			assert.deepEqual(bad.consumers, rows.map(row =>
				affected.includes(row.consumer) ? {...row, testResult: "failed"} : row));
		}
	}
	assert.ok(rows.every(row => row.testResult === "passed"));
});

test("a verified Kotlin or Wasmtime cache works offline and damage fails closed", async t => {
	const root = await scratch(t);
	const helper = await readFile("scripts/download-pinned-release-asset.sh", "utf8");
	await writeFile(join(root, "curl"), "#!/bin/bash\nexit 22\n", { mode: 0o755 });
	for(const [name, key] of [
		["kotlin-compiler", "LEAN_BRIDGE_KOTLIN_ARCHIVE"]
		, ["wasmtime-c-api", "LEAN_BRIDGE_WASMTIME_ARCHIVE"]
	]){
		const cache = join(root, name), output = cache + ".copy";
		const body = helper.replaceAll(/expected_sha256=[a-f0-9]{64}/gu, "expected_sha256=" + sha256(name));
		const invoke = (dest, env) => run("bash", ["-c", body, "download", name, dest]
			, { env: { PATH: root + ":" + process.env.PATH, ...env } });
		await writeFile(cache, name);
		await invoke(cache, {});
		await invoke(output, { [key]: cache });
		assert.equal(await readFile(output, "utf8"), name);
		await writeFile(cache, "damaged");
		await assert.rejects(invoke(output + ".bad", { [key]: cache }), /Neither pinned release route/u);
		await assert.rejects(readFile(output + ".bad"), { code: "ENOENT" });
	}
});
