#!/usr/bin/env node
/**
 * Record the reversible edits that #2511 (locked Docker or Nix builds for ordinary projects) and
 * the #2521 PHP-Wasm CI audit repair stacked on it make to history-pinned files, so readers of
 * earlier receipts can restore the exact source they name.
 * Run on the committed branch tip with a clean tree. The ledger holds one transition per
 * modified path from the branch base to the tip, newest first. A path whose newest recorded
 * source differs from the base also gets the unrecorded base edit, so every chain stays
 * continuous. Added files, evidence, generated site Wasm, and the history module and its tests
 * are not recorded. A binary already named in an earlier ledger must never be skipped.
 * For the separate Lean upgrade ledger use --lean-upgrade --baseline <full commit>
 * on the committed upgrade tip. Preserve the original isolation ledger as an input.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { gitSourceHistoryTransition } from "../tests/helpers/source-history-stream.mjs";

export const buildIsolationHistoryPath = "docs/evidence/build-isolation-source-history-20261222.json";
const upgradeHistoryPath = "docs/evidence/lean-upgrade-source-history-20261227.json";
const unrecorded = new Set(["tests/helpers/installed-release-source-history.mjs", "tests/helpers/installed-release-source-history-tests.mjs"]);
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const blobSha256 = (revision, path) => sha256(execFileSync("git", ["show", `${revision}:${path}`], { maxBuffer: 1 << 28 }));

// When integrating on top of another pinned branch, record only the changes
// since that exact parent. Never guess a base from the working directory.
const args = process.argv.slice(2);
const upgrade = args[0] === "--lean-upgrade";
if(upgrade)
{
	args.shift();
	assert.equal(args.length, 2, "Lean upgrades require an explicit --baseline");
}
if(args.length)
{
	assert.equal(args.length, 2);
	assert.equal(args[0], "--baseline");
	assert.match(args[1], /^[a-f0-9]{40}$/u);
}
// Only the history module and its tests, which load this ledger, may still be uncommitted.
const pending = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" })
	.split("\n").filter(Boolean).map(line => line.slice(3));
assert.ok(pending.every(path => unrecorded.has(path)), `Commit every recorded edit first: ${pending.join(", ")}`);
const release = git("rev-parse", "HEAD");
const baseline = args[1] ?? git("merge-base", "origin/master", release);
if(args.length) git("merge-base", "--is-ancestor", baseline, release);

// The newest transition already recorded for each path, in the order the history module reads them.
const ledger = async path => JSON.parse(await readFile(path, "utf8")).updates;
const recorded = new Map();
for(const update of await ledger("docs/evidence/installed-release-source-history-20261215.json"))
	if(!recorded.has(update.path)) recorded.set(update.path, update);
for(const update of await ledger("docs/evidence/installed-release-replay-history-20261215.json"))
	if(!recorded.has(update.path)) recorded.set(update.path, update);
for(const update of await ledger("docs/evidence/native-ci-scope-history-20261221.json"))
	recorded.set(update.path, update);
if(upgrade)
	for(const update of (await ledger(buildIsolationHistoryPath)).toReversed())
		recorded.set(update.path, update);

const paths = git("diff", "--diff-filter=M", "--name-only", baseline, release).split("\n")
	.filter(path => path && !path.startsWith("docs/evidence/") && !unrecorded.has(path));
const updates = [], gaps = [];
for(const path of paths)
{
	// The text ledger cannot reconstruct generated binaries. Their package
	// records and the site checks cover the compiled bytes independently.
	const constraintWasm = path.startsWith("site-smgen/constraints/bundle/") && path.endsWith(".wasm");
	const demoWasm = /^demos\/(lean-[a-z0-9-]+)\/runtime\/\1\.wasm$/u.test(path);
	if(constraintWasm || demoWasm)
	{
		assert.ok(!recorded.has(path), "Cannot omit a pinned binary: " + path);
		if(demoWasm)
		{
			const infoPath = path.replace(/[^/]+$/u, "package-info.json");
			const info = JSON.parse(git("show", release + ":" + infoPath));
			assert.equal(info.digests[path.slice("demos/".length)], blobSha256(release, path), path);
		}
		continue;
	}
	updates.push(await gitSourceHistoryTransition(path, baseline, release));
	const newest = recorded.get(path);
	if(!newest || newest.currentSha256 === blobSha256(baseline, path)) continue;
	// The base changed this file after its newest recorded source; record that edit too.
	const origin = git("log", "--format=%H", baseline, "--", path).split("\n")
		.find(commit => blobSha256(commit, path) === newest.currentSha256);
	assert.ok(origin, `No ancestor of ${baseline} holds the recorded source of ${path}`);
	updates.push(await gitSourceHistoryTransition(path, origin, baseline));
	gaps.push({ path, origin });
}
const result = canonicalJson({ schemaVersion: 1, baseline, release, updates });
if(upgrade) await writeFile(upgradeHistoryPath, result, { flag: "wx" });
else await writeFile(buildIsolationHistoryPath, result);
console.log({ baseline, release, paths: paths.length, transitions: updates.length, gaps, bytes: Buffer.byteLength(result), sha256: sha256(result) });
