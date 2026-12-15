#!/usr/bin/env node
/**
 * Record reversible edits for the exact installed-release source milestones.
 * Run on the reconciled checkout with only the history hub staged. No earlier
 * receipts are edited and consumers need no Git history to replay a transition.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { gitSourceHistoryTransition } from "../tests/helpers/source-history-stream.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const baseline = "4cd9af7459b5771ce83cd972bd99897946563110";
const candidate = "226b7fe8db2bfef130b0587bcfabd9b218e1f759";
const producer = "cbe7c6c5da156fb999660b65c883891b73438ef2";
const registration = "e7435aedc9f2b69ebeeff0948fc1e6c7d395061f";
const release = "cfcca8681ef652e03d92d35e6cbdef4d4f425649";
const hub = "tests/helpers/fin-refinement-source-history.mjs";
assert.deepEqual(process.argv.slice(2), []);
assert.equal(git("rev-parse", "HEAD"), release);
assert.equal(git("diff", "--cached", "--name-only"), hub);
assert.equal(git("diff", "--name-only"), "");
const tree = git("write-tree");
const paths = git("diff", "--diff-filter=M", "--name-only", baseline, tree)
	.split("\n").filter(path => !path.startsWith("docs/evidence/"));
assert.ok(paths.includes(hub));
const updates = [];
for(const path of paths)
{
	const revisions = [baseline, candidate];
	if(["docs/type-surface.v1.json", "src/adoption/test-profiles.mjs"].includes(path))
		revisions.push(registration);
	revisions.push(release);
	if(path === hub) revisions.push(tree);
	const blobs = git("rev-parse", ...revisions.map(ref => ref + ":" + path)).split("\n");
	assert.equal(blobs.length, revisions.length, path);
	for(let i = revisions.length - 1; i > 0; --i)
	{
		if(blobs[i] === blobs[i - 1]) continue;
		updates.push(await gitSourceHistoryTransition(path, revisions[i - 1], revisions[i]));
	}
}
// The hosted Perl job ran on the verifier branch, not on the package
// candidate. Include the complete CLI delta, including files added after
// baseline and the two Nix manifests whose order later reverted.
const cli = JSON.parse(git("show", producer + ":config/cli-package.v1.json"));
const changed = new Set(git("diff", "--name-only", producer, release).split("\n"));
const producerUpdates = [];
for(const path of cli.files.filter(name => changed.has(name)))
	producerUpdates.push(await gitSourceHistoryTransition(path, producer, release));
assert.equal(producerUpdates.length, 12);
const result = canonicalJson({
	schemaVersion: 1, baseline, candidate, registration, release
	, updates, producer, producerUpdates
});
await writeFile("docs/evidence/installed-release-source-history-20261215.json", result, { flag: "wx" });
console.log({ paths: paths.length, transitions: updates.length, bytes: Buffer.byteLength(result), sha256: sha256(result) });
