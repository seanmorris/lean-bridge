/**
 * Recover the exact source named by an installed-release or earlier receipt
 * without requiring the consumer checkout to contain predecessor commits.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sha256 } from "./source-history-digest.mjs";

export const installedReleaseHistoryPath = "docs/evidence/installed-release-source-history-20261215.json";
export const replayHistoryPath = "docs/evidence/installed-release-replay-history-20261215.json";
export const nativeCiHistoryPath = "docs/evidence/native-ci-scope-history-20261221.json";
export const buildIsolationHistoryPath = "docs/evidence/build-isolation-source-history-20261222.json";
export const leanUpgradeHistoryPath = "docs/evidence/lean-upgrade-source-history-20261227.json";
let index;
const transitions = () => {
	if(index) return index;
	const bytes = readFileSync(new URL("../../" + installedReleaseHistoryPath, import.meta.url));
	assert.equal(sha256(bytes), "0d7159f558c0049ad4dbaa509455266b1d8162dc1f2a391804f4387b35376e26");
	const history = JSON.parse(bytes);
	assert.equal(history.schemaVersion, 1);
	const grouped = Map.groupBy(history.updates, update => update.path);
	const replayBytes = readFileSync(new URL("../../" + replayHistoryPath, import.meta.url));
	assert.equal(sha256(replayBytes), "c8b3b125c022d1ba429920bae559f13373838d9d520933e34e3b48c3575af4fd");
	const replay = JSON.parse(replayBytes);
	assert.equal(replay.schemaVersion, 1);
	for(const [path, chain] of Map.groupBy(replay.updates, update => update.path))
	{
		assert.ok(!grouped.has(path), path);
		grouped.set(path, chain);
	}
	// Rewind only the exact CI, site, guide, and inventory edits. Keep the
	// earlier receipts and their source hashes intact for historical readers.
	const ciBytes = readFileSync(new URL("../../" + nativeCiHistoryPath, import.meta.url));
	assert.equal(sha256(ciBytes), "c670e18cd3c1c4ab38a8b1b8d31017f3e9553402fe1df1b7bb1d6b338b5d5f2e");
	const ci = JSON.parse(ciBytes);
	assert.equal(ci.schemaVersion, 1);
	for(const update of ci.updates)
		grouped.set(update.path, [update, ...grouped.get(update.path) ?? []]);
	// #2511 builds ordinary releases only in Docker or native Nix. Rewind exactly its edits, and
	// the base edits it found unrecorded, newest first, so older receipts restore their sources.
	const isolationBytes = readFileSync(new URL("../../" + buildIsolationHistoryPath, import.meta.url));
	assert.equal(sha256(isolationBytes), "2c81505e0690fd1275aebbb0020d8026111f219db08088819a9e919c2fbe1d9a");
	const isolation = JSON.parse(isolationBytes);
	assert.equal(isolation.schemaVersion, 1);
	for(const update of [...isolation.updates].reverse())
		grouped.set(update.path, [update, ...grouped.get(update.path) ?? []]);
	const upgradeBytes = readFileSync(new URL("../../" + leanUpgradeHistoryPath, import.meta.url));
	assert.equal(sha256(upgradeBytes), "d1a07c0846ebf1bee898fa2f5dbcf4c00f087f1054f22e640095d518fca31286");
	const upgrade = JSON.parse(upgradeBytes);
	assert.equal(upgrade.schemaVersion, 1);
	for(const update of upgrade.updates.toReversed())
		grouped.set(update.path, [update, ...grouped.get(update.path) ?? []]);
	for(const [path, chain] of grouped)
		for(let i = 1; i < chain.length; ++i)
			assert.equal(chain[i - 1].previousSha256, chain[i].currentSha256, path);
	const producer = new Map(history.producerUpdates.map(update => [update.path, update]));
	assert.equal(producer.size, history.producerUpdates.length);
	index = { grouped, producer, upgrade: new Map(upgrade.updates.map(update => [update.path, update])) };
	return index;
};

// Some older archive readers filter paths before asking the history hub
// to restore bytes. Include each authenticated release path at that boundary.
export const installedReleaseNormalizationPaths = Object.freeze([...transitions().grouped.keys()].sort());

/**
 * Reverse only exact recorded inputs, stopping at an intermediate candidate
 * if requested. Unrecognized bytes are never replaced by historical text.
 *
 * @param path - Repository-relative path in the original receipt.
 * @param source - Current or already restored file contents.
 * @param expected - Optional stopping SHA-256 for the enclosing history reader.
 */
export const beforeInstalledReleaseSource = (path, source, expected) => {
	const { grouped, producer } = transitions();
	const hosted = producer.get(path);
	// A verifier-branch source is not an ancestor of the package release.
	// Only a request for exactly that producer digest may take this edge.
	const chain = hosted && expected === hosted.previousSha256 ? [hosted] : grouped.get(path);
	if(!chain) return source;
	let current = source, digest = sha256(source);
	for(const update of chain)
	{
		if(digest === expected) break;
		if(digest !== update.currentSha256) continue;
		const text = current.toString(), chunks = [];
		let cursor = 0;
		for(const { start, previous, current: span } of update.edits)
		{
			assert.ok(Number.isSafeInteger(start) && cursor <= start && start <= text.length, path);
			assert.equal(text.slice(start, start + span.length), span, path);
			chunks.push(text.slice(cursor, start), previous);
			cursor = start + span.length;
		}
		chunks.push(text.slice(cursor));
		current = chunks.join("");
		digest = sha256(current);
		assert.equal(digest, update.previousSha256, path);
	}
	return current;
};

/**
 * Restore only the upgrade edge before replaying earlier fixture-specific edits.
 *
 * @param path - Original repository path.
 * @param source - Current bytes or text.
 */
export const beforeLeanUpgrade = (path, source) => {
	const edge = transitions().upgrade.get(path);
	return edge && sha256(source) === edge.currentSha256
		? beforeInstalledReleaseSource(path, source, edge.previousSha256) : source;
};
