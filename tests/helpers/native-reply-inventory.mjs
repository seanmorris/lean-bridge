/** @file Compare each native reply promotion with its own authenticated inventory, not today's. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sha256 } from "../../src/capsule/node.mjs";
import { beforeFinRefinementSource } from "./fin-refinement-source-history.mjs";

const readRevision = async ({ path, currentSha256 }) => {
	const source = beforeFinRefinementSource(path, await readFile(path, "utf8"), currentSha256);
	assert.equal(sha256(source), currentSha256, path);
	return source;
};

/**
 * Replay only source pin updates. Each caller still checks its own allowed changes to claims.
 *
 * @param historyPath - Recorded edits and digests for one transition.
 * @param reverse - The transition's exact inverse, which checks both digests.
 */
export const nativeReplyInventory = async (historyPath, reverse) => {
	const record = JSON.parse(await readFile(historyPath, "utf8"));
	const byPath = new Map(record.updates.map(update => [update.path, update]));
	const inventory = byPath.get("docs/type-surface.v1.json");
	assert.ok(inventory, historyPath);
	const text = await readRevision(inventory);
	const previous = JSON.parse(reverse(text, inventory));
	const refreshed = new Set();
	for(const evidence of previous.evidence) for(const file of evidence.files)
	{
		const update = byPath.get(file.path);
		if(update && update.previousSha256 === file.sha256)
		{
			if(!refreshed.has(file.path)) await readRevision(update);
			file.sha256 = update.currentSha256;
			refreshed.add(file.path);
		}
	}
	assert.ok(refreshed.size > 0, historyPath);
	return { document: JSON.parse(text), previous };
};
