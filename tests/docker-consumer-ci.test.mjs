/**
 * Tests the targeted Docker consumer retry boundary.
 *
 * @file
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import "./helpers/ci-provisioning-tests.mjs";
import { consumerMatrixSortedNixJobs as expectedNixJobs }
	from "./helpers/consumer-matrix-live-topology.mjs";

const execute = promisify(execFile);
const workflowPath = ".github/workflows/consumer-matrix.yml";
const runnerPath = "scripts/test-docker-consumer-ci.sh";
const retryPath = "scripts/retry-lean-bootstrap-ci.sh";
const sourceClosurePath = "scripts/check-consumer-source-closure.sh";

const fakeNpm = `#!/usr/bin/env bash
set -euo pipefail
count=0
if [[ -f "$LEAN_BRIDGE_RETRY_COUNT" ]]; then count=$(<"$LEAN_BRIDGE_RETRY_COUNT"); fi
count=$((count + 1))
printf '%s\n' "$count" > "$LEAN_BRIDGE_RETRY_COUNT"
if [[ "$LEAN_BRIDGE_RETRY_MODE" == "transient" && "$count" -eq 1 ]]; then
  echo 'error: Init/Data/List/MinMaxIdx.lean:297:12: \`simp\` made no progress' >&2
  exit 2
fi
if [[ "$LEAN_BRIDGE_RETRY_MODE" == "permanent" ]]; then
  echo 'ordinary consumer failure' >&2
  exit 7
fi
if [[ "$LEAN_BRIDGE_RETRY_MODE" == "persistent" ]]; then
  echo 'build> error: /build/lean/src/Init/Data/List/MinMaxIdx.lean:308:8: \`simp\` made no progress' >&2
  exit 9
fi
if [[ "$LEAN_BRIDGE_RETRY_MODE" == "unrelated" ]]; then
  echo 'Built Init/Data/List/MinMaxIdx.lean'
  echo 'error: Other.lean:297:12: \`simp\` made no progress' >&2
  exit 3
fi
echo 'consumer passed'
`;

const runFixture = async mode => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-docker-retry-"));
	try
	{
		const npm = join(scratch, "npm");
		const count = join(scratch, "count");
		await writeFile(npm, fakeNpm);
		await chmod(npm, 0o755);
		try
		{
			const result = await execute("bash", ["scripts/test-docker-consumer-ci.sh"], {
				cwd: process.cwd()
				, env: {
					...process.env
					, PATH: `${scratch}:${process.env.PATH}`
					, LEAN_BRIDGE_RETRY_COUNT: count
					, LEAN_BRIDGE_RETRY_MODE: mode
				}
			});
			return { code: 0, stdout: result.stdout, stderr: result.stderr, attempts: Number(await readFile(count, "utf8")) };
		} catch(error)
		{
			return {
				code: error.code
				, stdout: error.stdout
				, stderr: error.stderr
				, attempts: Number(await readFile(count, "utf8"))
			};
		}
	} finally
	{
		await rm(scratch, { recursive: true, force: true });
	}
};

const runStandaloneRetryFixture = async mode => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-bootstrap-retry-"));
	try
	{
		const command = join(scratch, "consumer");
		const count = join(scratch, "count");
		await writeFile(command, fakeNpm);
		await chmod(command, 0o755);
		try
		{
			const result = await execute("bash", [retryPath, command], {
				cwd: process.cwd()
				, env: { ...process.env, LEAN_BRIDGE_RETRY_COUNT: count, LEAN_BRIDGE_RETRY_MODE: mode }
			});
			return { code: 0, ...result, attempts: Number(await readFile(count, "utf8")) };
		} catch(error)
		{
			return { code: error.code, stdout: error.stdout, stderr: error.stderr
				, attempts: Number(await readFile(count, "utf8")) };
		}
	} finally
	{
		await rm(scratch, { recursive: true, force: true });
	}
};

test("Docker consumer CI retries the exact transient Lean bootstrap failure", async () => {
	const result = await runFixture("transient");
	assert.equal(result.code, 0);
	assert.equal(result.attempts, 2);
	assert.match(result.stderr, /Retrying the exact pinned derivation once/);
});

test("Docker consumer CI does not retry an unrelated failure", async () => {
	const result = await runFixture("permanent");
	assert.equal(result.code, 7);
	assert.equal(result.attempts, 1);
	assert.doesNotMatch(result.stderr, /Retrying/);
});

test("Lean bootstrap retries only a matching diagnostic and preserves a second failure", async () => {
	const transient = await runStandaloneRetryFixture("transient");
	assert.equal(transient.code, 0);
	assert.equal(transient.attempts, 2);
	assert.match(transient.stderr, /Retrying the exact command once/);
	const permanent = await runStandaloneRetryFixture("permanent");
	assert.equal(permanent.code, 7);
	assert.equal(permanent.attempts, 1);
	assert.doesNotMatch(permanent.stderr, /Retrying/);
	const unrelated = await runStandaloneRetryFixture("unrelated");
	assert.equal(unrelated.code, 3);
	assert.equal(unrelated.attempts, 1);
	const persistent = await runStandaloneRetryFixture("persistent");
	assert.equal(persistent.code, 9);
	assert.equal(persistent.attempts, 2);
	assert.equal(persistent.stdout.match(/MinMaxIdx\.lean:308:8/gu)?.length, 2);
});

test("Wasm runtime builds retry only make Init under GitHub Actions", async t => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-init-retry-"));
	t.after(() => rm(scratch, { recursive: true, force: true }));
	const env = {
		...process.env, PATH: scratch + ":" + process.env.PATH
		, LEAN_WASM_PROJECT_ROOT: process.cwd(), LEAN_WASM_HOST_LEAN_PREFIX: scratch
		, LEAN_WASM_RUNTIME_CACHE: scratch, LEAN_WASM_LEAN_SOURCE: scratch
		, LEAN_WASM_EMSDK: scratch, LEAN_WASM_RUNTIME_FACET: "full"
	};
	// Prepare the same cached source and runtime identities the script checks
	// before it can run make. No Lean, CMake, or network access is needed.
	const config = [
		"source scripts/lean-runtime-config.sh"
		, 'echo "$LEAN_WASM_RUNTIME_BUILD_ID" "$LEAN_WASM_LEAN_COMMIT" "$LEAN_WASM_PATCH_SET_SHA" "$LEAN_WASM_RUNTIME_PROFILE" "$LEAN_WASM_LIBUV_COMMIT"'
	].join("\n");
	const { stdout } = await execute("bash", ["-c", config], { env });
	const [id, lean, patches, profile, uv] = stdout.trim().split(" ");
	const root = join(scratch, id), libuv = join(root, "cmake/libuv/src/libuv");
	for(const dir of [libuv, join(root, "source"), join(root, "cmake/lib/lean")])
		await mkdir(dir, { recursive: true });
	await writeFile(join(scratch, ".lean-wasm-source-commit"), lean);
	await writeFile(join(root, "source/.lean-wasm-patched"), [lean, patches, profile].join(" "));
	await writeFile(join(libuv, ".lean-wasm-source-commit"), uv);
	await writeFile(join(root, "cmake/lib/lean/libleanrt.a"), "fixture");
	for(const name of ["emcmake", "cmake"]) await symlink("/bin/true", join(scratch, name));
	await writeFile(join(scratch, "make"), `#!/usr/bin/env bash
echo "$*" >> "$LEAN_BRIDGE_INIT_TRACE"
echo 'error: Init/Data/List/MinMaxIdx.lean:297:12: \`simp\` made no progress' >&2
exit 9
`, { mode: 0o755 });
	for(const actions of ["true", "false"])
	{
		const trace = join(scratch, "trace-" + actions);
		await assert.rejects(execute("bash", ["scripts/build-lean-runtime.sh"], {
			env: { ...env, GITHUB_ACTIONS: actions, LEAN_BRIDGE_INIT_TRACE: trace }
		}), { code: 9 });
		const calls = (await readFile(trace, "utf8")).trim().split("\n");
		assert.ok(calls[0].includes(" Init LEAN_AR=" + scratch + "/upstream/bin/llvm-ar "));
		assert.match(calls[0], / Init .* LAKE_EXTRA_ARGS=Init:static$/u);
		assert.deepEqual(calls, actions === "true" ? [calls[0], calls[0]] : [calls[0]]);
	}
});

test("every direct universal-core CI build uses the exact transient retry", async () => {
	for(const path of [workflowPath, ".github/workflows/reviewed-fin-wasm-entry.yml"])
	{
		const source = await readFile(path, "utf8");
		const lines = source.split("\n").filter(line => line.includes(
			"nix build .#universal-core-artifacts --out-link"));
		assert.ok(lines.length > 0, path);
		assert.ok(lines.every(line => line.trimStart().startsWith(
			"bash scripts/retry-lean-bootstrap-ci.sh nix build ")), path);
	}
});

const dockerJob = source => source.split("  docker-engine:\n")[1]
	?.split("\n  perl-consumer:\n")[0];

const assertBoundedCheckout = source => {
	const job = dockerJob(source);
	assert.ok(job);
	assert.match(job, /^ {10}fetch-depth: 1$/mu);
	assert.match(job, /^ {10}sparse-checkout: \|$/mu);
	assert.match(job, /^ {12}\/\*$/mu);
	assert.match(job, /^ {12}!\/\*\/$/mu);
	assert.match(job, /^ {12}\/docs\/$/mu);
	assert.match(job, /^ {12}!\/docs\/evidence\/$/mu);
	for(const directory of [
		".github", "acceptance", "config", "containers", "demos", "nix"
		, "notices", "patches", "poc", "schema", "scripts", "site", "src"
		, "tests"
	]) assert.match(job, new RegExp(`^ {12}/${directory.replace(".", "\\.")}/$`, "mu"));
	assert.match(job, /^ {10}sparse-checkout-cone-mode: false$/mu);
	assert.match(job, /git rev-list --objects --missing=print HEAD/u);
	assert.match(job, /test "\$missing_blobs" -gt 1000/u);
	assert.match(job, /test "\$git_bytes" -lt 2097152/u);
	assert.match(job, /test "\$source_bytes" -lt 2097152/u);
	assert.match(job, /^ {10}LEAN_BRIDGE_CONSUMER_SOURCE_MODE: sparse-path$/mu);
};

test("Docker consumer checkout omits the retained evidence corpus and fails closed", async () => {
	const source = await readFile(workflowPath, "utf8");
	assertBoundedCheckout(source);
	const job = dockerJob(source);
	assert.ok(job);
	const alter = (from, to = "") => {
		const changed = job.replace(from, to);
		assert.notEqual(changed, job);
		return source.replace(job, changed);
	};
	for(const [label, altered] of [
		["evidence exclusion", alter("            !/docs/evidence/\n")]
		, ["non-cone mode", alter("          sparse-checkout-cone-mode: false\n")]
		, ["missing-blob floor", alter("          test \"$missing_blobs\" -gt 1000\n")]
		, ["Git size ceiling", alter("          test \"$git_bytes\" -lt 2097152\n")]
		, ["path source mode", alter("          LEAN_BRIDGE_CONSUMER_SOURCE_MODE: sparse-path\n")]
	]) {
		assert.throws(() => assertBoundedCheckout(altered), label);
	}
});

const workflowJobs = source => {
	const starts = [...source.matchAll(/^ {2}([A-Za-z0-9_-]+):\s*$/gmu)];
	return new Map(starts.map((match, index) => [
		match[1]
		, source.slice(match.index
			, starts[index + 1]?.index ?? source.length)
	]));
};

const metadataSparsePatterns = [
	"/*", "!/*/", "/.github/", "/acceptance/", "/config/"
	, "/containers/", "/demos/"
	, "/integrations/guarantees/consumers/intervals.binding-ir.json"
	, "/nix/", "/notices/", "/patches/"
	, "/poc/", "/schema/", "/scripts/", "/site/", "/src/", "/tests/"
	, "/docs/", "!/docs/evidence/*", "/docs/evidence/*.json"
	, "/docs/evidence/*.md", "/docs/evidence/*.xml"
	, "/docs/evidence/*/index.json"
];

const genericRecordArchive
	= "docs/evidence/php-wasm-generic-records-20261007";

const assertNixSourceClosures = source => {
	const jobs = workflowJobs(source);
	const sparseValue = ["  LEAN_BRIDGE_CONSUMER_SPARSE_CHECKOUT: |"
		, ...metadataSparsePatterns.map(pattern => `    ${pattern}`)].join("\n");
	assert.ok(source.includes(sparseValue));
	const actual = [...jobs].filter(([, job]) => job.includes(
		"uses: cachix/install-nix-action@v31")).map(([name]) => name).sort();
	assert.deepEqual(actual, expectedNixJobs);
	const dedicated = jobs.get("nix-cache");
	assert.match(dedicated, /^ {10}sparse-checkout: \|$/mu);
	assert.doesNotMatch(dedicated, /docs\/evidence/u);
	const producer = jobs.get("type-surface-authentication");
	assert.match(producer
		, /node scripts\/create-core-type-surface-evidence-receipt[.]mjs/u);
	assert.match(producer
		, /name: consumer-type-surface-\$\{\{ github[.]sha \}\}/u);
	const reviewed = jobs.get("reviewed-ir-admission");
	assert.match(reviewed, /^ {4}needs: type-surface-authentication$/mu);
	assert.match(reviewed, /^ {8}uses: actions\/download-artifact@v8$/mu);
	assert.match(reviewed
		, /LEAN_BRIDGE_TYPE_SURFACE_EVIDENCE_RECEIPT=\$GITHUB_WORKSPACE\/build\/consumer-type-surface\/receipt[.]json/u);
	const phpWasmCorpus = jobs.get("php-wasm-corpus");
	assert.match(phpWasmCorpus
		, /LEAN_BRIDGE_PHP_WASM_GENERIC_RECORD_TEST=1 node --test --test-concurrency=1 tests\/php-wasm-generic-records[.]test[.]mjs/u);
	assert.match(phpWasmCorpus
		, /^ {6}- name: Materialize the bounded PHP-Wasm generic-record replay archive$/mu);
	assert.match(phpWasmCorpus
		, /^ {8}if: matrix[.]profile == 'refinements'$/mu);
	assert.match(phpWasmCorpus
		, new RegExp(`^ {10}archive=${genericRecordArchive}$`, "mu"));
	assert.match(phpWasmCorpus
		, /^ {10}git sparse-checkout add "\/\$archive\/"$/mu);
	assert.match(phpWasmCorpus
		, /^ {10}test "\$bytes" -eq 250321$/mu);
	assert.ok(phpWasmCorpus.indexOf(
		"run: bash scripts/check-consumer-source-closure.sh")
		< phpWasmCorpus.indexOf("git sparse-checkout add \"/$archive/\""));
	assert.equal(source.split(genericRecordArchive).length - 1, 1);
	for(const [name, job] of jobs)
		if(name !== "php-wasm-corpus")
			assert.doesNotMatch(job
				, /php-wasm-generic-records-20261007/u, name);
	for(const name of expectedNixJobs.filter(item =>
		!["docker-engine", "nix-cache"].includes(item))) {
		const job = jobs.get(name);
		assert.ok(job, name);
		if(["combined-native-projection", "reviewed-fin-wasm-entry", "npm-publication"].includes(name))
			assert.match(job, /^ {4}needs: \[type-surface-authentication, projection-runtime\]$/mu, name);
		else if(["php-wasm-receivers", "php-wasm-callback-results", "php-wasm-corpus", "php-multi-profile"].includes(name))
			assert.match(job, /^ {4}needs: \[type-surface-authentication, php-wasm-runtime\]$/mu, name);
		else assert.match(job, /^ {4}needs: type-surface-authentication$/mu, name);
		assert.match(job
			, /^ {10}sparse-checkout: \$\{\{ env\.LEAN_BRIDGE_CONSUMER_SPARSE_CHECKOUT \}\}$/mu
			, name);
		assert.match(job, /^ {10}sparse-checkout-cone-mode: false$/mu, name);
		assert.match(job
			, /^ {8}run: bash scripts\/check-consumer-source-closure\.sh$/mu
			, name);
		// A companion download cannot stand in for the type-surface receipt.
		const receipt = job.split(/^ {6}- /mu).filter(step =>
			/^ {10}name: consumer-type-surface-\$\{\{ github[.]sha \}\}$/mu.test(step));
		assert.equal(receipt.length, 1, name);
		assert.match(receipt[0], /^ {8}uses: actions\/download-artifact@v8$/mu, name);
		assert.match(job
			, /LEAN_BRIDGE_TYPE_SURFACE_EVIDENCE_RECEIPT=\$GITHUB_WORKSPACE\/build\/consumer-type-surface\/receipt[.]json/u
			, name);
		}
};

test("every downstream Nix job has one bounded metadata-only source closure"
	, async () => {
		const source = await readFile(workflowPath, "utf8");
		assertNixSourceClosures(source);
		const jobs = workflowJobs(source);
		// Each wheel must use the selected interpreter. An isolated engine would
		// use its own Python for both runs and overwrite the first ABI's evidence.
		const python = jobs.get("native-consumers")
			.split("        id: python_host_imports\n")[1].split("\n      - name:")[0];
		assert.match(python, /^ {10}LEAN_BRIDGE_BUILD_BACKEND: host$/mu);
		assert.match(python, /^ {10}LEAN_BRIDGE_REQUIRE_DECLARED_BACKEND: "1"$/mu);
		assert.ok(python.includes('for interpreter in "$HOST_PYTHON_311" "$HOST_PYTHON_312"'));
		assert.ok(python.includes('LEAN_BRIDGE_HOST_PYTHON="$interpreter"'));
		for(const name of ["browser-consumer", "node-consumers"
			, "native-consumers"]) {
			const job = jobs.get(name);
			for(const required of [
				"    needs: type-surface-authentication\n"
				, "          sparse-checkout-cone-mode: false\n"
				, "        uses: actions/download-artifact@v8\n"
				, "        run: echo \"LEAN_BRIDGE_TYPE_SURFACE_EVIDENCE_RECEIPT=$GITHUB_WORKSPACE/build/consumer-type-surface/receipt.json\" >> \"$GITHUB_ENV\"\n"
			]) {
				const changed = job.replace(required, "");
				assert.notEqual(changed, job, `${name}: ${required.trim()}`);
				assert.throws(() => assertNixSourceClosures(
					source.replace(job, () => changed))
					, { name: "AssertionError" }, name);
			}
			}
		const materialization
			= "          git sparse-checkout add \"/$archive/\"\n";
		const withoutGenericRecordArchive = source.replace(materialization, "");
		assert.notEqual(withoutGenericRecordArchive, source);
		assert.throws(() => assertNixSourceClosures(withoutGenericRecordArchive)
			, { name: "AssertionError" }, "PHP-Wasm generic-record archive");
	}
);

test("consumer source closure rejects retained payloads and reports its bounds"
	, async () => {
		const source = await readFile(sourceClosurePath, "utf8");
		for(const expression of [
			/find docs\/evidence -mindepth 2 -type f/u
			, /! -name index\.json/u, /git rev-list --objects --missing=print/u
			, /test "\$missing_blobs" -gt 1000/u
			, /test "\$git_kib" -lt 2097152/u
			, /test "\$source_kib" -lt 2097152/u
			, /test "\$evidence_kib" -lt 1572864/u
		]) assert.match(source, expression);
	}
);

const fakeClosureGit = `#!/usr/bin/env bash
set -euo pipefail
test "$1" = rev-list
for index in $(seq 1 1001); do printf '?blob-%s\\n' "$index"; done
`;
const fakeClosureDu = `#!/usr/bin/env bash
set -euo pipefail
case "\${!#}" in
  .git) printf '1024\\t.git\\n';;
  docs/evidence) printf '2048\\tdocs/evidence\\n';;
  .) printf '4096\\t.\\n';;
  *) exit 64;;
esac
`;
const fakeClosureDf = `#!/usr/bin/env bash
set -euo pipefail
printf 'bounded disk\\n'
`;

const runSourceClosureFixture = async retainedPayload => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-source-closure-"));
	try
	{
		const bin = join(scratch, "bin");
		const evidence = join(scratch, "docs", "evidence");
		await mkdir(join(evidence, "archive"), { recursive: true });
		await mkdir(join(scratch, ".git"));
		await writeFile(join(evidence, "vo1220-exact-type-surface-v1.json"), "{}\n");
		await writeFile(join(evidence, "archive", "index.json"), "{}\n");
		if(retainedPayload)
			await writeFile(join(evidence, "archive", "run.tap"), "payload\n");
		await mkdir(bin);
		for(const [name, source] of [
			["git", fakeClosureGit], ["du", fakeClosureDu]
			, ["df", fakeClosureDf]
		]) {
			const path = join(bin, name);
			await writeFile(path, source);
			await chmod(path, 0o755);
		}
		try
		{
			const result = await execute("bash", [join(process.cwd()
				, sourceClosurePath)], {
				cwd: scratch
				, env: {
					...process.env, PATH: `${bin}:${process.env.PATH}`
					, GITHUB_WORKSPACE: scratch
				}}
			);
			return { code: 0, stdout: result.stdout, stderr: result.stderr };
		}
		catch(error)
		{ return { code: error.code, stdout: error.stdout, stderr: error.stderr }; }
	}
	finally
	{ await rm(scratch, { recursive: true, force: true }); }
};

test("consumer source closure accepts metadata and refuses one retained payload"
	, async () => {
		const accepted = await runSourceClosureFixture(false);
		assert.equal(accepted.code, 0);
		assert.match(accepted.stdout, /missing blobs: 1001/u);
		assert.match(accepted.stdout, /evidence metadata KiB: 2048/u);
		const refused = await runSourceClosureFixture(true);
		assert.equal(refused.code, 1);
		assert.match(refused.stderr
			, /Retained evidence payload escaped.*archive\/run\.tap/u);
	}
);

const fakeNix = `#!/usr/bin/env bash
set -euo pipefail
flake=
for argument in "$@"; do
  case "$argument" in path:*#*) flake="$argument";; esac
done
test -n "$flake"
source_path=$(printf '%s' "$flake" | sed -e 's/^path://' -e 's/#.*$//')
test -f "$source_path/flake.nix"
test -f "$source_path/package.json"
test -f "$source_path/tests/consumer-node.test.mjs"
test ! -e "$source_path/docs/evidence"
printf '%s\n' "$flake" >> "$LEAN_BRIDGE_SPARSE_TRACE"
`;

const fakeNode = `#!/usr/bin/env bash
set -euo pipefail
test "$1" = --test
test "$2" = tests/consumer-node.test.mjs
printf 'node:%s\n' "$*" >> "$LEAN_BRIDGE_SPARSE_TRACE"
echo 'consumer passed'
`;

test("Docker consumer builds from one evidence-free path snapshot", async () => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-docker-sparse-"));
	try
	{
		const bin = join(scratch, "bin");
		const trace = join(scratch, "trace");
		await mkdir(bin);
		for(const [name, source] of [["nix", fakeNix], ["node", fakeNode]])
		{
			const path = join(bin, name);
			await writeFile(path, source);
			await chmod(path, 0o755);
		}
		const result = await execute("bash", [runnerPath], {
			cwd: process.cwd(), maxBuffer: 8 * 1024 * 1024
			, env: {
				...process.env, PATH: `${bin}:${process.env.PATH}`
				, RUNNER_TEMP: scratch
				, LEAN_BRIDGE_CONSUMER_SOURCE_MODE: "sparse-path"
				, LEAN_BRIDGE_SPARSE_TRACE: trace
			}
		});
		assert.match(result.stdout, /consumer passed/u);
		const records = (await readFile(trace, "utf8")).trim().split("\n");
		assert.equal(records.length, 3);
		assert.match(records[0], /^path:.+#universal-core-artifacts$/u);
		assert.match(records[1], /^path:.+#npm-package$/u);
		assert.equal(records[2], "node:--test tests/consumer-node.test.mjs");
		const sourceRoot = records[0]
			.slice("path:".length, -"#universal-core-artifacts".length);
		await assert.rejects(access(sourceRoot));
	}
	finally
	{ await rm(scratch, { recursive: true, force: true }); }
});

test("Docker consumer rejects unknown source modes before execution", async () => {
	await assert.rejects(execute("bash", [runnerPath], {
		cwd: process.cwd()
		, env: {
			...process.env, LEAN_BRIDGE_CONSUMER_SOURCE_MODE: "unknown"
		}
	}), error => {
		assert.equal(error.code, 2);
		assert.match(error.stderr, /Unknown consumer source mode: unknown/u);
		return true;
	});
});
