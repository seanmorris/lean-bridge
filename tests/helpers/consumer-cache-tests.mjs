/** @file Check the same-run callback handoff and shared compiler cache boundaries. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { sha256 } from "../../src/capsule/node.mjs";

const run = promisify(execFile);
const read = path => readFile(path, "utf8");
const workflow = name => read(".github/workflows/" + name + ".yml");

test("matching PHP and Perl toolchain inputs share keys without mixing in candidate builds", async () => {
	const php = new Set(), perl = new Set();
	for(const name of await readdir(".github/workflows"))
	{
		if(!name.endsWith(".yml")) continue;
		const text = await read(".github/workflows/" + name);
		for(const [, key] of text.matchAll(/build\/php-wasm-sdk\n +build\/php-wasm-host\n +key: (.+)/gu))
			php.add(key);
		for(const [, key] of text.matchAll(/path: \.toolchains\/perl\n +key: (.+)/gu))
			if(key.includes("hashFiles('scripts/build-perl-toolchains.mjs')")) perl.add(key);
	}
	assert.equal(php.size, 1);
	assert.match([...php][0], /hashFiles\(.*bootstrap-php-wasm-ci\.sh/u);
	assert.equal(perl.size, 1);
});

test("consumer summary receives every upstream job exactly once", async () => {
	const jobs = (await workflow("consumer-matrix")).split("\njobs:\n")[1];
	const upstream = [...jobs.matchAll(/^ {2}([\w-]+):$/gmu)]
		.map(match => match[1]).filter(id => id !== "support-summary");
	const summary = jobs.split("\n  support-summary:\n")[1].split("    runs-on:")[0];
	const needs = [...summary.matchAll(/^ {6}- ([\w-]+)$/gmu)].map(match => match[1]);
	assert.deepEqual(needs.sort(), upstream.sort());
});

test("all eight installed callback jobs require the same verified run artifact", async () => {
	const source = await workflow("consumer-matrix");
	const jobs = source.split(/^ {2}(?=[\w-]+:$)/mu);
	const producer = jobs.find(job => job.startsWith("callback-runtime:"));
	assert.ok(producer.includes("bash scripts/build-lean-link-spike.sh"));
	assert.ok(producer.includes("bash .github/actions/callback-runtime/archive.sh pack"));
	assert.ok(producer.includes("sha256: ${{ steps.pack.outputs.sha256 }}"));
	const restore = await read(".github/actions/callback-runtime/action.yml");
	for(const step of [producer, restore]) assert.ok(step.includes("name: callback-runtime-${{ github.sha }}"));
	const consumers = jobs.filter(job => job.includes("name: Callback-result lifetimes in installed"));
	assert.equal(consumers.length, 8);
	for(const job of consumers)
	{
		const id = job.split(":")[0];
		assert.match(job, /^ {4}needs: callback-runtime$/mu, id);
		assert.ok(job.includes("uses: ./.github/actions/callback-runtime\n        with:\n          sha256: ${{ needs.callback-runtime.outputs.sha256 }}"), id);
		assert.ok(job.includes("build/" + id.replace(/results$/u, "result-runtime.log")), id);
		assert.doesNotMatch(job, /build-lean-link-spike\.sh/u);
	}
});

test("callback inputs round-trip across clean workspaces and fail closed before unpacking", async t => {
	const temp = await mkdtemp(join(tmpdir(), "callback-handoff-"));
	t.after(() => rm(temp, { recursive: true, force: true }));
	const env = { PATH: process.env.PATH
		, RUNNER_TEMP: temp
		, GITHUB_OUTPUT: join(temp, "outputs")
		, GITHUB_JOB: "owned-cpp-callback-results" };
	const script = resolve(".github/actions/callback-runtime/archive.sh");
	const producer = join(temp, "producer"), consumer = join(temp, "consumer");
	for(const root of [producer, consumer])
	{
		await mkdir(root);
		for(const name of ["scripts", "patches"]) await symlink(resolve(name), join(root, name));
	}
	const { stdout } = await run("bash", ["-ec", 'export LEAN_WASM_PROJECT_ROOT="$PWD"; source scripts/lean-runtime-config.sh; echo "$LEAN_WASM_RUNTIME_BUILD_ID"']
		, { cwd: producer, env });
	const id = stdout.trim(), target = "build/lean-runtime/" + id;
	const files = ["build/lean-link-spike/lazy/main.wasm"
		, "build/callback-runtime.log"
		, ...["cmake/include/lean/version.h"
			, "source/LICENSE"
			, "source/.lean-wasm-patched"
			, "source/src/runtime/object.h"
			, "cmake/lib/lean/libInit.a"
			, "cmake/lib/lean/libleanrt.a"
			, "cmake/libuv/src/libuv/libuv.a"].map(file => target + "/" + file)];
	for(const file of files)
	{
		const path = join(producer, file);
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, file.endsWith(".lean-wasm-patched") ? id.replaceAll("-", " ") : file);
	}
	await run("bash", [script, "pack"], { cwd: producer, env });
	const digest = (await read(env.GITHUB_OUTPUT)).trim().split("=")[1];
	const restore = hash => run("bash", [script, "restore"]
		, { cwd: consumer, env: { ...env, CALLBACK_RUNTIME_SHA256: hash } });
	await assert.rejects(restore("0".repeat(64)));
	await assert.rejects(access(join(consumer, "build")), { code: "ENOENT" });
	await restore(digest);
	for(const file of files)
	{
		const output = file.replace("callback-runtime.log", "owned-cpp-callback-result-runtime.log");
		assert.equal(await read(join(consumer, output)), await read(join(producer, file)));
	}
});

test("a corrupt Kotlin cache is replaced only after a verified download", async t => {
	const temp = await mkdtemp(join(tmpdir(), "kotlin-cache-"));
	t.after(() => rm(temp, { recursive: true, force: true }));
	const archive = join(temp, "cache.zip"), dest = join(temp, "compiler.zip");
	await writeFile(archive, "corrupt");
	await writeFile(dest, "original");
	const helper = await read("scripts/download-pinned-release-asset.sh");
	const digest = "1adb6f1a5845ba0aa5a59e412e44c8e405236b957de1a9683619f1dca3b16932";
	assert.ok(helper.includes("expected_sha256=" + digest + "\n"));
	const fixture = helper.replace(digest, sha256("compiler"));
	// Simulate a bad release response and control the pinned API fallback.
	await writeFile(join(temp, "curl"), `#!/bin/bash
set -eu
echo "\${!#}" >> routes
while [[ "$1" != --output ]]; do shift; done
case "$3" in
  https://api.github.com/*) printf %s "$RESPONSE" > "$2" ;;
  *) echo "<html>error</html>" > "$2" ;;
esac
`, { mode: 0o755 });
	const install = response => run("bash", ["-c", fixture, "download", "kotlin-compiler", dest]
		, { cwd: temp
			, env: { PATH: temp + ":" + process.env.PATH
			, LEAN_BRIDGE_KOTLIN_ARCHIVE: archive, RESPONSE: response } });
	await assert.rejects(install("bad"), /Neither pinned release route/u);
	assert.equal(await read(dest), "original");
	assert.equal(await read(archive), "corrupt");
	await install("compiler");
	assert.equal(await read(dest), "compiler");
	assert.equal(await read(archive), "compiler");
	await rm(dest);
	await install("bad");
	assert.equal(await read(dest), "compiler");
	const routes = await read(join(temp, "routes"));
	assert.deepEqual(routes.trim().split("\n").map(url => new URL(url).hostname)
		, ["github.com", "api.github.com", "github.com", "api.github.com"]);
});
