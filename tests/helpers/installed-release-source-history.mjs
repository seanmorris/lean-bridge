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
let index;
const transitions = () => {
	if(index) return index;
	const bytes = readFileSync(new URL("../../" + installedReleaseHistoryPath, import.meta.url));
	assert.equal(sha256(bytes), "2cc18aed551e22e77e1abd7a74590e3bc9f07a6bf4a837280305aa07c7162020");
	const history = JSON.parse(bytes);
	assert.equal(history.schemaVersion, 1);
	const grouped = Map.groupBy(history.updates, update => update.path);
	const replayBytes = readFileSync(new URL("../../" + replayHistoryPath, import.meta.url));
	assert.equal(sha256(replayBytes), "08dcc483d5fa24061db1abfb6ad89300b8b5a29e79d3720d6c6542fc849eb317");
	const replay = JSON.parse(replayBytes);
	assert.equal(replay.schemaVersion, 1);
	for(const update of replay.updates)
	{
		assert.ok(!grouped.has(update.path), update.path);
		grouped.set(update.path, [update]);
	}
	for(const [path, chain] of grouped)
		for(let i = 1; i < chain.length; ++i)
			assert.equal(chain[i - 1].previousSha256, chain[i].currentSha256, path);
	const producer = new Map(history.producerUpdates.map(update => [update.path, update]));
	assert.equal(producer.size, history.producerUpdates.length);
	index = { grouped, producer };
	return index;
};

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
