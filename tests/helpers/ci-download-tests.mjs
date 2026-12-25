/** @file Simulate the hosted runner's downloads with local Git and stub package tools. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const scratch = async t => {
	const path = await mkdtemp(join(tmpdir(), "ci-download-"));
	t.after(() => rm(path, { recursive: true, force: true }));
	return path;
};

const fixture = async root => {
	const cwd = join(root, "source");
	await mkdir(join(cwd, "evidence"), { recursive: true });
	const git = async (...args) => (await run("git", args, { cwd })).stdout.trim();
	await git("init", "--quiet");
	await git("config", "uploadpack.allowFilter", "true");
	await git("config", "uploadpack.allowAnySHA1InWant", "true");
	await writeFile(join(cwd, ".gitattributes"), "*.js text\n");
	await writeFile(join(cwd, "evidence/.gitattributes"), "*.bin binary\n");
	await writeFile(join(cwd, "evidence/archive.bin"), "not an attribute");
	await git("add", ".");
	await git("-c", "user.name=Fixture", "-c", "user.email=test@example.org", "commit", "-qm", "initial");
	return { cwd, git, sha: await git("rev-parse", "HEAD") };
};

const templateEnv = "          GIT_TEMPLATE_DIR: ${{ runner.temp }}/attribute-template";
const prefetch = /^[*&]warm-attributes\n/u;
const checkoutIssues = workflow => {
	const issues = [];
	let checked = 0;
	const jobs = workflow.split("\njobs:\n")[1].split(/^ {2}(?=[\w-]+:$)/mu);
	for(const job of jobs)
	{
		const id = job.split(":")[0];
		const steps = job.split("\n    steps:\n")[1]?.split(/^ {6}- /mu).slice(1) ?? [];
		let seeds = 0;
		for(const step of steps)
		{
			if(prefetch.test(step)) seeds++;
			const checkout = /^(?: {8})?uses: actions\/checkout@/mu.test(step);
			if(checkout !== step.split("\n").includes(templateEnv))
				issues.push(id + ": template must be scoped to the checkout step");
			if(!checkout) continue;
			checked++;
			if(seeds !== 1) issues.push(id + ": expected one prefetch before checkout, found " + seeds);
			// An always() checkout can still run after an earlier step fails.
			else if(step.includes("if: always()") && !prefetch.test(steps[0]))
				issues.push(id + ": prefetch must run before any step that can fail");
			seeds = 0;
		}
		if(seeds) issues.push(id + ": prefetch without a following checkout");
	}
	if(!checked || checked !== workflow.match(/uses: actions\/checkout@/gu)?.length)
		issues.push("not all checkout steps were inspected");
	return issues;
};

test("each sparse checkout prepares its own Git template on the same runner", async () => {
	const issues = [];
	for(const name of await readdir(".github/workflows"))
	{
		if(!/\.ya?ml$/u.test(name)) continue;
		const source = await readFile(join(".github/workflows", name), "utf8");
		if(!/GIT_TEMPLATE_DIR|warm-attributes/u.test(source)) continue;
		for(const issue of checkoutIssues(source)) issues.push(name + ": " + issue);
	}
	assert.deepEqual(issues, []);
});

test("a duplicate prefetch in one job cannot cover a missing or skipped prefetch in another", () => {
	const seed = "      - *warm-attributes\n";
	const checkout = "      - uses: actions/checkout@v6\n        if: always()\n        env:\n" + templateEnv + "\n";
	const jobs = "name: fixture\njobs:\n  observations:\n    steps:\n      - &warm-attributes\n        run: true\n";
	const summary = checkout + "  summary:\n    steps:\n";
	assert.deepEqual(checkoutIssues(jobs + seed + summary + checkout), [
		"observations: expected one prefetch before checkout, found 2"
		, "summary: expected one prefetch before checkout, found 0"
	]);
	const guard = "      - run: exit 1\n";
	assert.deepEqual(checkoutIssues(jobs + summary + guard + seed + checkout)
		, ["summary: prefetch must run before any step that can fail"]);
	assert.deepEqual(checkoutIssues(jobs + summary + seed + guard + checkout), []);
});

const checkoutSeed = async name => {
	const workflow = await readFile(".github/workflows/" + name + ".yml", "utf8");
	return workflow.split("      - &warm-attributes\n")[1].split("        run: |\n")[1]
		.split("\n      - ")[0].replaceAll(/^ {10}/gmu, "");
};

// actions/checkout non-cone mode writes the patterns itself. Using
// git sparse-checkout set here would silently create a missing info directory.
const writeCheckoutPatterns = async cwd => {
	await run("git", ["config", "core.sparseCheckout", "true"], { cwd });
	const { stdout } = await run("git", ["rev-parse", "--git-path", "info/sparse-checkout"], { cwd });
	await writeFile(resolve(cwd, stdout.trim()), "/.gitattributes\n");
};

test("sparse checkout starts offline with exactly the pinned attributes, no evidence blobs", async t => {
	const root = await scratch(t);
	const { git, sha } = await fixture(root);
	const command = await checkoutSeed("consumer-matrix");
	assert.equal(command, await checkoutSeed("perl-consumer"));
	const env = { ...process.env, RUNNER_TEMP: root
		, GITHUB_SERVER_URL: "file://" + root
		, GITHUB_REPOSITORY: "source", GITHUB_SHA: sha };
	const result = await run("bash", ["-c", command], { cwd: root, env });
	assert.doesNotMatch(result.stdout, /::warning::/u);
	const template = join(root, "attribute-template");
	assert.deepEqual((await readdir(template)).sort(), ["info", "objects"]);
	assert.deepEqual(await readdir(join(template, "info")), []);
	const cwd = join(root, "destination");
	await run("git", ["init", "--quiet", cwd], { env: { ...env, GIT_TEMPLATE_DIR: template } });
	const objects = (await run("git", ["cat-file", "--batch-all-objects", "--batch-check=%(objectname)"], { cwd }))
		.stdout.trim().split("\n").sort();
	assert.deepEqual(objects, [await git("rev-parse", "HEAD:.gitattributes")
		, await git("rev-parse", "HEAD:evidence/.gitattributes")].sort());
	const dest = (...args) => run("git", args, { cwd });
	await dest("remote", "add", "origin", "file://" + root + "/source");
	await dest("fetch", "--depth=1", "--filter=blob:none", "origin", sha);
	await dest("remote", "set-url", "origin", "file://" + root + "/offline");
	await writeCheckoutPatterns(cwd);
	await dest("checkout", "--detach", sha);
	assert.equal(await readFile(join(cwd, ".gitattributes"), "utf8"), "*.js text\n");
	await assert.rejects(dest("cat-file", "-e", "HEAD:evidence/archive.bin"));
});

const stub = (path, name, body) => writeFile(join(path, name), "#!/bin/bash\nset -eu\n" + body + "\n", { mode: 0o755 });

test("an unavailable attribute batch falls back after three requests, without a partial template", async t => {
	const root = await scratch(t);
	const { sha } = await fixture(root);
	await stub(root, "sleep", "exit 0");
	await stub(root, "timeout", `if [[ \${!#} == "$GITHUB_SHA" ]]; then exec /usr/bin/timeout "$@"; fi
echo batch >> "$RUNNER_TEMP/calls"
exit 128`);
	const env = { ...process.env, RUNNER_TEMP: root
		, GITHUB_SERVER_URL: "file://" + root
		, GITHUB_REPOSITORY: "source", GITHUB_SHA: sha
		, PATH: root + ":" + process.env.PATH };
	const result = await run("bash", ["-c", await checkoutSeed("consumer-matrix")], { cwd: root, env });
	assert.match(result.stdout, /::warning::Attribute prefetch failed/u);
	assert.equal(await readFile(join(root, "calls"), "utf8"), "batch\n".repeat(3));
	const template = join(root, "attribute-template");
	const cwd = join(root, "destination");
	await run("git", ["init", "--quiet", cwd], { env: { ...env, GIT_TEMPLATE_DIR: template } });
	await writeCheckoutPatterns(cwd);
	assert.deepEqual(await readdir(template), ["info"]);
});

test("pinned Git fetch recovers once, uses a warm checkout offline, and refuses a wrong commit", async t => {
	const root = await scratch(t);
	const source = await fixture(root);
	const dest = join(root, "build");
	const env = { ...process.env, PATH: root + ":" + process.env.PATH, RUNNER_TEMP: root };
	await stub(root, "sleep", "exit 0");
	await stub(root, "timeout", `echo attempt >> "$RUNNER_TEMP/calls"
[[ $(wc -l < "$RUNNER_TEMP/calls") -gt 1 ]] || exit 124
exec /usr/bin/timeout "$@"`);
	const fetch = (pin, path = dest) => run("bash", [resolve("scripts/fetch-pinned-source.sh")
		, path, "file://" + source.cwd, pin], { env });
	await fetch(source.sha);
	await run("git", ["checkout", "--detach", source.sha], { cwd: dest });
	assert.equal(await readFile(join(dest, "evidence/archive.bin"), "utf8"), "not an attribute");
	await stub(root, "timeout", "echo unexpected >> \"$RUNNER_TEMP/calls\"; exit 73");
	await fetch(source.sha);
	const calls = () => readFile(join(root, "calls"), "utf8");
	assert.equal(await calls(), "attempt\nattempt\n");
	await assert.rejects(fetch("main"), { code: 2 });
	await assert.rejects(fetch("a".repeat(40)), { code: 73 });
	assert.equal(await calls(), "attempt\nattempt\n" + "unexpected\n".repeat(3));
	await stub(root, "timeout", "exit 0");
	await assert.rejects(fetch("b".repeat(40)), /Source revision differs/u);
	await assert.rejects(fetch(source.sha, root), /nonempty source directory/u);
});

test("apt retries only the download, skips installed tools, and never repeats dpkg", async t => {
	const root = await scratch(t);
	const env = { PATH: root + ":" + process.env.PATH, LEAN_BRIDGE_APT_MIRRORS: join(root, "mirrors") };
	await stub(root, "sudo", '[[ $1 == -n ]]; shift; exec "$@"');
	await stub(root, "dpkg-query", 'if [[ ${!#} == git ]]; then echo installed; else exit 1; fi');
	await stub(root, "mvn", 'echo "Apache Maven ${MAVEN_TEST_VERSION:-3.9.11} (fixture)"');
	await stub(root, "apt-get", `echo "$*" >> calls
if [[ $1 == --download-only ]]; then
  if [[ ! -e retry ]]; then touch retry; exit 124; fi
  exit "\${SECOND_STATUS:-0}"
fi
if [[ $1 == --no-download ]]; then exit "\${INSTALL_STATUS:-0}"; fi`);
	await writeFile(env.LEAN_BRIDGE_APT_MIRRORS, "http://azure.archive.ubuntu.com/ubuntu/\nhttps://archive.ubuntu.com/ubuntu/\n");
	const install = (packages, options = {}) => run("bash", [resolve("scripts/install-ci-apt.sh"), ...packages],
		{ cwd: root, env: { ...env, ...options } });
	const calls = join(root, "calls");
	await install(["git", "maven"]);
	await assert.rejects(readFile(calls), { code: "ENOENT" });
	await assert.rejects(install(["--allow-unauthenticated"]), { code: 2 });
	await install(["git", "maven", "unzip"]);
	assert.match(await readFile(env.LEAN_BRIDGE_APT_MIRRORS, "utf8"), /^https:\/\/archive\.ubuntu\.com\/ubuntu\/\tpriority:1/u);
	assert.equal(await readFile(calls, "utf8"), "update\n--download-only install -y unzip\n".repeat(2) + "--no-download install -y unzip\n");
	await writeFile(calls, "");
	await assert.rejects(install(["maven"], { MAVEN_TEST_VERSION: "3.9.1", SECOND_STATUS: "100" }), { code: 100 });
	assert.equal(await readFile(calls, "utf8"), "update\n--download-only install -y maven\n".repeat(2));
	await writeFile(calls, "");
	await assert.rejects(install(["unzip"], { INSTALL_STATUS: "47" }), { code: 47 });
	assert.equal(await readFile(calls, "utf8"), "update\n--download-only install -y unzip\n--no-download install -y unzip\n");
});

test("current Chromium and Maven jobs require the bounded installer before consumer execution", async () => {
	const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	const check = (id, command) => {
		const body = workflow.split("\n  " + id + ":\n")[1].split(/^ {2}[\w-]+:\n/mu)[0];
		const steps = body.split(/^ {6}- /mu);
		const install = steps.findIndex(step => command.test(step));
		const bound = steps.findIndex(step => step.includes("uses: ./.github/actions/bounded-apt"));
		const firstTest = steps.findIndex(step => /npm run test:|node --test\b/u.test(step));
		assert.ok(bound > 0 && install > bound && (firstTest === -1 || install < firstTest), id);
		assert.match(steps[install], /^ {8}timeout-minutes: 20$/mu, id);
		assert.doesNotMatch(steps[install], /continue-on-error:/u, id);
	};
	for(const id of ["browser-consumer", "php-wasm-receivers"
		, "php-wasm-callback-results", "php-wasm-consumers", "php-wasm-corpus"])
		check(id, /^ {8}(?:run: | {2})bash scripts\/install-playwright-browsers\.sh chromium$/mu);
	for(const id of ["owned-perl-callback-results", "owned-jvm-callback-results"
		, "combined-native-projection", "managed-consumers", "owned-jvm-values"])
		check(id, /^ {10}bash scripts\/install-ci-apt\.sh [\w .+-]*\bmaven\b[\w .+-]*$/mu);
});
