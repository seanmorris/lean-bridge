/**
 * Authenticate historical type-surface inventories without rereading every
 * unchanged evidence byte in each Core shard.
 *
 * The Core prerequisite authenticates the complete live corpus and binds that
 * pass to the exact commit. Historical inventories may retain older source
 * hashes, so changed paths are reconstructed from the same immutable Git tree
 * and passed through the source-history normalizer. Unchanged paths remain
 * covered directly by the authenticated live inventory.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { readTypeSurface } from "../../src/adoption/type-surface.mjs";
import { typeSurfaceEvidenceFiles } from "../../src/adoption/type-surface-evidence-receipt.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import { beforeFinRefinementSource } from "./fin-refinement-source-history.mjs";
import { readGitSourceBatch as historicalTypeSurfaceGitSources } from "./git-source-batch.mjs";

export { historicalTypeSurfaceGitSources };

const revisionPattern = /^[a-f0-9]{40}$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const liveDocuments = new Map();

const revisionAt = repository => {
	const revision = execFileSync("git", [
		"-C", repository, "rev-parse", "HEAD"
	], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
	assert.match(revision, revisionPattern);
	return revision;
};

const liveDocument = async (repository, revision) => {
	const receipt = process.env.LEAN_BRIDGE_TYPE_SURFACE_EVIDENCE_RECEIPT ?? "";
	const key = `${repository}\0${revision}\0${receipt}`;
	let pending = liveDocuments.get(key);
	if(pending === undefined)
	{
		pending = readTypeSurface({ repository }).then(result => result.document);
		liveDocuments.set(key, pending);
		pending.catch(() => liveDocuments.delete(key));
	}
	return pending;
};

/**
 * Return exact live path/digest pairs after the normal byte or receipt pass.
 *
 * @param options - Repository selection.
 * @param options.repository - Repository root.
 */
export const authenticatedTypeSurfaceEvidence = async (options = {}) => {
	let { repository = resolve(".") } = options;
	repository = resolve(repository);
	const document = await liveDocument(repository, revisionAt(repository));
	return new Map(typeSurfaceEvidenceFiles(document)
		.map(file => [file.path, file.sha256]));
};

/**
 * Require every historical evidence pin to be either the already-authenticated
 * live pin or a valid source-history projection of the exact live Git blob.
 *
 * @param historical - Historical type-surface document.
 * @param input - Legacy normalizer or injectable controls.
 */
export const assertHistoricalTypeSurfaceEvidence = async (
	historical, input = {}
) => {
	assert.ok(historical && typeof historical === "object");
	const options = typeof input === "function" ? { normalize: input } : input;
	let { live, normalize = beforeFinRefinementSource
		, readSources = historicalTypeSurfaceGitSources
		, repository = resolve(".") } = options;
	repository = resolve(repository);
	const revision = revisionAt(repository);
	if(live === undefined) live = await liveDocument(repository, revision);
	const liveFiles = new Map(typeSurfaceEvidenceFiles(live)
		.map(file => [file.path, file.sha256]));
	const historicalFiles = typeSurfaceEvidenceFiles(historical);
	const changed = historicalFiles.filter(file =>
		liveFiles.get(file.path) !== file.sha256);
	const sources = readSources(changed.map(file => file.path), revision, repository);
	assert.ok(sources instanceof Map);
	assert.equal(sources.size, changed.length);
	for(const file of changed)
	{
		assert.match(file.sha256, digestPattern);
		const source = sources.get(file.path);
		assert.ok(Buffer.isBuffer(source), file.path);
		const liveDigest = liveFiles.get(file.path);
		if(liveDigest !== undefined)
			assert.equal(sha256(source), liveDigest, file.path);
		assert.equal(sha256(normalize(
			file.path, source, file.sha256
		)), file.sha256, file.path);
	}
	return Object.freeze({
		count: historicalFiles.length
		, inherited: historicalFiles.length - changed.length
		, reconstructed: changed.length
	});
};
