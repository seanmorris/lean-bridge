/**
 * Verify the installed-release history with the same no-Git reader used by
 * shallow consumers. A verifier snapshot must not become the default package.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import test from "node:test";
import { installedReleaseStyle } from "../../scripts/lib/installed-release-style.mjs";
import { resolveDotnetHost, runNativeTool } from "./native-effect-consumers.mjs";
import { beforeFinRefinementSource, finRefinementNormalizationPaths } from "./fin-refinement-source-history.mjs";
import { beforeInstalledReleaseSource, buildIsolationHistoryPath, installedReleaseHistoryPath, leanUpgradeHistoryPath, nativeCiHistoryPath, replayHistoryPath } from "./installed-release-source-history.mjs";
import { sha256, withInventoryDigest } from "./source-history-digest.mjs";

const history = JSON.parse(await readFile(installedReleaseHistoryPath, "utf8"));
/**
 * Read a ledger path as this checkout holds it. A sparse checkout leaves some tracked files out of
 * the working tree, and those are read from HEAD. Any other missing path still fails.
 *
 * @param path - Repository path named by a ledger.
 */
const liveSource = async path => {
	try
	{ return await readFile(path, "utf8"); }
	catch(error)
	{
		if(error.code !== "ENOENT") throw error;
		const listed = execFileSync("git", ["ls-files", "-t", "--", path], { encoding: "utf8" });
		assert.equal(listed, `S ${path}\n`, `${path} is missing, and the sparse checkout did not leave it out`);
		return execFileSync("git", ["show", `HEAD:${path}`], { encoding: "utf8", maxBuffer: 1 << 29 });
	}
};
// A file as an older layer left it: newer recorded edits, such as #2511's, are rewound first.
const asRecorded = async (path, digest) => beforeInstalledReleaseSource(path, await liveSource(path), digest);

const checkLedger = async ledger => {
	const { baseline, release, updates } = JSON.parse(await readFile(ledger, "utf8"));
	assert.match(baseline, /^[a-f0-9]{40}$/u);
	assert.match(release, /^[a-f0-9]{40}$/u);
	const newest = new Map();
	for(const update of updates) if(!newest.has(update.path)) newest.set(update.path, update);
	assert.ok(newest.size > 0);
	for(const [path, { currentSha256, previousSha256 }] of newest)
	{
		const live = ledger === leanUpgradeHistoryPath ? await liveSource(path) : await asRecorded(path, currentSha256);
		assert.equal(sha256(live), currentSha256, path);
		assert.equal(sha256(beforeInstalledReleaseSource(path, live, previousSha256)), previousSha256, path);
		const drift = live + "\n";
		assert.equal(beforeInstalledReleaseSource(path, drift, previousSha256), drift, path);
		assert.ok(finRefinementNormalizationPaths.includes(path), path);
	}
	return updates;
};

test("the Lean upgrade ledger rewinds only exact live sources", async () => {
	await checkLedger(leanUpgradeHistoryPath);
});

test("the build isolation ledger rewinds exactly its recorded edits and the base edit it found unrecorded", async () => {
	const updates = await checkLedger(buildIsolationHistoryPath);
	// Both files also changed on the base without a ledger. Replay past that second edit.
	for(const path of ["docs/lean/setup.md", "scripts/generate-site-content.mjs"])
	{
		const chain = updates.filter(update => update.path === path);
		assert.equal(chain.length, 2, path);
		assert.equal(chain[0].previousSha256, chain[1].currentSha256, path);
		assert.equal(sha256(await asRecorded(path, chain[1].previousSha256)), chain[1].previousSha256, path);
	}
});
test("CI scope, timeout, and shared input replay accepts only the recorded changes", async () => {
	const { updates } = JSON.parse(await readFile(nativeCiHistoryPath, "utf8"));
	const failures = [];
	for(const { path, currentSha256, previousSha256 } of updates)
	{
		try
		{
			const live = await asRecorded(path, currentSha256);
			assert.equal(sha256(live), currentSha256, path);
			assert.equal(sha256(beforeInstalledReleaseSource(path, live, previousSha256)), previousSha256, path);
			const drift = live + "\n";
			assert.equal(beforeInstalledReleaseSource(path, drift, previousSha256), drift, path);
		}
		catch(error)
		{ failures.push({ path, currentSha256, message: error.message }); }
	}
	assert.deepEqual(failures, []);
});

test("old receipt path filters see every installed release and replay transition", async () => {
	const replay = JSON.parse(await readFile(replayHistoryPath, "utf8"));
	for(const { path } of [...history.updates, ...replay.updates])
		assert.ok(finRefinementNormalizationPaths.includes(path), path);
});

test("the author guide split preserves the generated type reference for older receipts", async () => {
	const path = "docs/reference/types.md";
	const prior = "d6d1bf036c0ac7133ea8a3a71fb8800aefbcf88eff66db06261ccfbd5e03546d";
	const live = await readFile(path, "utf8");
	const restored = beforeFinRefinementSource(path, live, prior);
	assert.equal(sha256(restored), prior);
	assert.notEqual(restored, live);
	const drift = live + "\n";
	assert.equal(beforeFinRefinementSource(path, drift, prior), drift);
});

test("receiver receipts can stop before either TypeScript documentation revision", async () => {
	const paths = [
		"docs/evidence/owned-javascript-borrows-20261001.md"
		, "docs/evidence/owned-javascript-receivers-20261001.md"
		, "docs/evidence/owned-javascript-transfers-20260930.md"
	];
	for(const path of paths)
	{
		const updates = history.updates.filter(row => row.path === path);
		assert.equal(updates.length, 2, path);
		const checkout = await readFile(path);
		assert.equal(sha256(checkout), updates[0].currentSha256, path);
		for(const { currentSha256, previousSha256 } of updates)
		{
			const source = beforeFinRefinementSource(path, checkout, currentSha256);
			assert.equal(sha256(source), currentSha256, path);
			assert.equal(sha256(beforeFinRefinementSource(path, checkout, previousSha256)), previousSha256, path);
			const drift = source + "\n";
			assert.equal(beforeFinRefinementSource(path, drift, previousSha256), drift, path);
		}
	}
});

test("scoped inventory hashing distinguishes equal-length text and never caches mutable input", () => {
	const prefix = "x".repeat(32 * 1024 * 1024);
	const a = prefix + "a", b = prefix + "b";
	const digest = sha256(a), other = sha256(b);
	assert.notEqual(digest, other);
	const error = new Error("replay interrupted");
	assert.throws(() => withInventoryDigest(() => {
		assert.equal(sha256(a), digest);
		assert.equal(withInventoryDigest(() => sha256(a)), digest);
		assert.equal(sha256(b), other);
		const bytes = Buffer.from(a);
		assert.equal(sha256(bytes), digest);
		bytes[bytes.length - 1]++;
		assert.equal(sha256(bytes), other);
		throw error;
	}), error);
	assert.equal(withInventoryDigest(() => sha256(a)), digest);
});

test("release style pins cover only exact reviewed bytes and never mask correctness diagnostics", async () => {
	const { files, processor } = installedReleaseStyle;
	const style = { ruleId: "jsdoc/require-file-overview" };
	const errors = [
		{ ruleId: "no-constant-condition" }
		, { ruleId: "@typescript-eslint/no-unused-vars" }
		, { ruleId: "no-undef" }
		, { ruleId: null, fatal: true }
		, { ...style, fatal: true }
	];
	const messages = [style, ...errors];
	const lint = (path, source) => {
		assert.deepEqual(processor.preprocess(source, path), [source]);
		return processor.postprocess([messages], path);
	};
	assert.ok(files.length > 0);
	for(const path of files)
	{
		if(path.startsWith("integrations/"))
			assert.match(path, /^integrations\/guarantees\/consumers\/(?:borrow|callbacksubtypes|intervals|transfer|worker)\.mts$/u);
		else assert.match(path, /^(?:src|tests\/fixtures)\/[\w./-]+\.(?:mjs|mts|ts)$/u);
		const original = await readFile(path, "utf8");
		assert.deepEqual(lint(resolve(path), original), errors, path);
		assert.deepEqual(lint(resolve(path), original + "\n"), messages, path);
		assert.deepEqual(lint(resolve(path + ".copy"), original), messages, path);
	}
});

test("installed release inputs recover each pinned version without replacing unrecognized input", async () => {
	const baseline = "214b77b9dddbe93b8ccd764dfe6a75226a800a83";
	const updates = history.updates.filter(row => (row.baseline ?? row.previousCommit) === baseline);
	assert.equal(updates.length, 8);
	const surface = updates.find(update => update.path === "docs/type-surface.v1.json");
	assert.equal(surface.previousSha256, "3d921160ecb5516266f5ddd4ef8d95c0a25a5d14812396243010ca6bacb402ab");
	assert.equal(surface.edits.length, 35);
	for(const { path, currentSha256, previousSha256 } of updates)
	{
		const checkout = await readFile(path, "utf8");
		const source = beforeInstalledReleaseSource(path, checkout, currentSha256);
		assert.equal(sha256(source), currentSha256, path);
		assert.equal(sha256(beforeInstalledReleaseSource(path, checkout, previousSha256)), previousSha256, path);
		const forged = source + "\n";
		assert.equal(beforeInstalledReleaseSource(path, forged, previousSha256), forged, path);
	}
});

test("relocated SDK consumers preserve the earlier compiler invocations only for exact sources", async () => {
	const baseline = "5dcf132fe88178b6b33a0778eab43205952eb7ec";
	const callers = history.updates.filter(row => row.baseline === baseline && row.path !== "tests/helpers/fin-refinement-source-history.mjs");
	assert.equal(callers.length, 16);
	for(const { path, currentSha256, previousSha256 } of callers)
	{
		const checkout = await readFile(path, "utf8");
		const source = beforeInstalledReleaseSource(path, checkout, currentSha256);
		assert.equal(sha256(source), currentSha256, path);
		assert.equal(sha256(beforeFinRefinementSource(path, checkout, previousSha256)), previousSha256, path);
		const drift = checkout.replace("join(sdkBin,", "join(wrongBin,");
		assert.notEqual(drift, checkout, path);
		assert.equal(beforeFinRefinementSource(path, drift, previousSha256), drift, path);
	}
});

test("the selected .NET launcher survives a runtime PATH without publisher tools", async t => {
	const dir = await mkdtemp(join(tmpdir(), "selected host "));
	t.after(() => rm(dir, { recursive: true, force: true }));
	const host = join(dir, "dotnet");
	await symlink(process.execPath, host);
	const selected = await resolveDotnetHost({ PATH: dir + ":/usr/bin:/bin" });
	assert.equal(selected, host);
	for(const command of [host, relative(process.cwd(), host)])
		assert.equal(await resolveDotnetHost({ LEAN_BRIDGE_DOTNET: command, PATH: "/unavailable" }), host);
	const isolated = { PATH: "/unavailable" };
	await assert.rejects(runNativeTool("dotnet", ["--version"], dir, isolated), /ENOENT/u);
	assert.equal(await runNativeTool(selected, ["--version"], dir, isolated), process.version);
});

test("the C# conversion probe reverses only the exact equality implementation", async () => {
	const path = "tests/owned-dotnet-conversions.test.mjs";
	const prior = "564f5647f9cd0cdf2a101674ec7affbe8935a5ce7580129bb1a607baabff2d8b";
	const source = await readFile(path, "utf8");
	assert.equal(sha256(beforeFinRefinementSource(path, source, prior)), prior);
	const changed = source.replace("ticket.SameIdentity(other)", "false");
	assert.notEqual(changed, source);
	assert.equal(beforeFinRefinementSource(path, changed, prior), changed);
});

test("the JVM conversion probe retains the original producer and rejects altered equality calls", async () => {
	const path = "tests/helpers/owned-jvm-conversion-calls.mjs";
	const prior = "a8b0cc081a48a7f5a69676b5d1556e6bed6b02376a319451947415cd145d9bb4";
	const source = await readFile(path, "utf8");
	assert.equal(sha256(beforeFinRefinementSource(path, source, prior)), prior);
	const changed = source.replace("ticket.sameIdentity(other)", "false");
	assert.notEqual(changed, source);
	assert.equal(beforeFinRefinementSource(path, changed, prior), changed);
});

test("pre-Fin graph readers can reverse release-only changes before applying their own edits", async () => {
	for(const path of [
		"tests/php-wasm-ordinary.test.mjs"
		, "src/backends/native/runtime-broker.mjs"
		, "src/backends/perl/Runtime.xs"
		, "src/backends/rust/copied-assets.mjs"
		, "src/release/package-set-receipt.mjs"
		, "tests/helpers/python-wheel-install.mjs"
	]) {
		const chain = history.updates.filter(row => row.path === path);
		const source = await asRecorded(path, chain[0].currentSha256);
		assert.equal(sha256(source), chain[0].currentSha256, path);
		assert.equal(sha256(beforeFinRefinementSource(path, source)), chain.at(-1).previousSha256, path);
		assert.equal(beforeFinRefinementSource(path, source, sha256(source)), source, path);
		const drift = source + "\n";
		assert.equal(beforeFinRefinementSource(path, drift), drift, path);
	}
});

test("relocated Perl and PHP-Wasm replays recover only the authenticated installer and verifier", async () => {
	const { updates } = JSON.parse(await readFile(replayHistoryPath, "utf8"));
	assert.deepEqual(updates.map(update => update.path), [
		"scripts/lib/candidate-zend-worker-deploy.mjs"
		, "scripts/lib/candidate-zend-worker-deploy.mjs"
		, "tests/helpers/owned-perl-callback-result-variant-evidence-tests.mjs"
	]);
	assert.equal(updates[0].previousSha256, "6806ae14f02d5b539d98d4b29fbc6c5214da2c5ad19298916e08cae2c1900354");
	assert.equal(updates[1].previousSha256, "dd62b60c7df0fd47ca26d7b2edc90d2d4be66a602799bc4f75774850551fea70");
	for(const { path, currentSha256, previousSha256 } of updates)
	{
		const checkout = await readFile(path, "utf8");
		// Even the first replay entry can sit below a newer build-isolation edit.
		const source = beforeInstalledReleaseSource(path, checkout, currentSha256);
		const drift = checkout + "\n";
		assert.equal(beforeInstalledReleaseSource(path, drift, currentSha256), drift);
		assert.equal(sha256(beforeInstalledReleaseSource(path, checkout, previousSha256)), previousSha256, path);
		assert.equal(sha256(source), currentSha256, path);
		assert.equal(beforeInstalledReleaseSource(path, source, currentSha256), source);
		assert.equal(sha256(beforeInstalledReleaseSource(path, source, previousSha256)), previousSha256, path);
		const forged = source + "\n";
		assert.equal(beforeInstalledReleaseSource(path, forged, previousSha256), forged, path);
	}
});
test("the verifier branch is reachable only at its exact requested CLI source digest", async () => {
	assert.equal(history.producer, "cbe7c6c5da156fb999660b65c883891b73438ef2");
	assert.equal(new Set(history.producerUpdates.map(row => row.path)).size, 12);
	for(const { path, currentSha256, previousSha256 } of history.producerUpdates)
	{
		const source = beforeFinRefinementSource(path, await readFile(path, "utf8"), currentSha256);
		assert.equal(sha256(source), currentSha256, path);
		assert.equal(sha256(beforeFinRefinementSource(path, source, previousSha256)), previousSha256, path);
		const changed = source + "\n";
		assert.equal(beforeInstalledReleaseSource(path, changed, previousSha256), changed, path);
		if(path.startsWith("nix/"))
			assert.notEqual(sha256(beforeInstalledReleaseSource(path, source)), previousSha256, path);
	}
});

for(const [baseline, file, marker] of [
	["39596d7ad7fa32a274a7c75954ac9dbe06c5f0d6", "package.json", "node scripts/lint.mjs"]
	, ["041fe38f5f7a8cf1b05cf3ef1ba722793c261844", ".github/workflows/consumer-matrix.yml", "--require-complete"]
]) test("the release gate reverses only the exact " + file + " and its inventory references", async () => {
	const updates = history.updates.filter(row => row.baseline === baseline);
	assert.deepEqual(updates.map(row => row.path), [file, "docs/type-surface.v1.json"]);
	for(const {path, previousSha256, currentSha256} of updates)
	{
		const checkout = await readFile(path, "utf8");
		const source = beforeInstalledReleaseSource(path, checkout, currentSha256);
		assert.equal(sha256(source), currentSha256, path);
		const previous = beforeInstalledReleaseSource(path, checkout, previousSha256);
		assert.equal(sha256(previous), previousSha256, path);
		const changed = source.replace(path === file ? marker : updates[0].currentSha256, "invalid");
		assert.notEqual(changed, source);
		assert.equal(beforeInstalledReleaseSource(path, changed, previousSha256), changed);
	}
});

test("the CLI reader stops at each exact historical version", async () => {
	const path = "config/cli-package.v1.json";
	const [repair, candidate] = history.updates.filter(row => row.path === path);
	assert.equal(repair.previousSha256, candidate.currentSha256);
	const source = beforeFinRefinementSource(path, await readFile(path, "utf8"), repair.currentSha256);
	for(const digest of [repair.currentSha256, candidate.currentSha256, candidate.previousSha256])
	{
		const historical = beforeFinRefinementSource(path, source, digest);
		assert.equal(sha256(historical), digest);
		assert.equal(beforeFinRefinementSource(path, historical, digest), historical);
	}
	assert.equal(beforeInstalledReleaseSource("unrelated.json", source, repair.previousSha256), source);
});
