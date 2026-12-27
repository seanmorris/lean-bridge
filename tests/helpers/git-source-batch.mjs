/**
 * Read exact source blobs from Git with bounded batches and a per-process cache.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { posix, resolve } from "node:path";

const revisionPattern = /^[a-f0-9]{40}$/u;
const objectPattern = /^[a-f0-9]{40,64}$/u;
const maxObjectBytes = 64 * 1024 * 1024;
const maxBatchBytes = 32 * 1024 * 1024;
const maxCacheBytes = 64 * 1024 * 1024;
const gitSources = new Map();
let retainedGitSourceBytes = 0;

const safePath = path => {
	assert.equal(typeof path, "string");
	assert.equal(posix.normalize(path), path);
	assert.ok(path && !path.startsWith("/") && !path.split("/").includes(".."));
	assert.doesNotMatch(path, /[:\0\r\n]/u);
	return path;
};

/**
 * Read a single immutable source. A preload is only a hint: discovery of
 * an unlisted dependency still reads its actual Git bytes.
 *
 * @param revision - Full Git commit.
 * @param path - Repository-relative source path.
 * @param limit - Preserve narrower per-reader file limits, including on a hit.
 */
export const readGitSource = (revision, path, limit = maxObjectBytes) => {
	assert.match(revision, revisionPattern);
	safePath(path);
	assert.ok(Number.isSafeInteger(limit) && limit > 0 && limit <= maxObjectBytes);
	const hit = gitSources.get(`${resolve(".")}\0${revision}\0${path}`);
	if(hit === undefined)
		return execFileSync("git", ["cat-file", "blob", `${revision}:${path}`]
			, { maxBuffer: limit });
	assert.ok(hit.length <= limit, path);
	return Buffer.from(hit);
};

/**
 * Prime the cache from an archive's source list. The caller must still
 * discover the closure independently and compare every archived byte.
 *
 * @param index - Index with pinned producer and checker revisions.
 */
export const preloadGitSources = index => {
	const allowed = [index.producerCommit, index.checkerCommit, index.archiveCommit];
	const groups = Map.groupBy(index.selectedSources, item =>
		typeof item === "string" ? index.producerCommit : item.revision);
	for(const [revision, entries] of groups)
	{
		assert.ok(allowed.includes(revision), "Unexpected archive source revision");
		readGitSourceBatch(entries.map(item =>
			typeof item === "string" ? item : item.path), revision);
	}
};

/**
 * Read a bounded set of exact Git blobs with one object query and bounded
 * batches. Callers authenticate the returned bytes against their evidence.
 *
 * @param paths - Safe repository-relative paths.
 * @param revision - Exact Git commit.
 * @param root - Repository root.
 */
export const readGitSourceBatch = (
	paths, revision, root = resolve(".")
) => {
	assert.match(revision, revisionPattern);
	assert.ok(Array.isArray(paths));
	root = resolve(root);
	const selected = [...new Set(paths.map(safePath))].toSorted();
	if(selected.length === 0) return new Map();
	const sources = new Map(), missing = [];
	for(const path of selected)
	{
		const key = `${root}\0${revision}\0${path}`, cached = gitSources.get(key);
		if(cached === undefined) missing.push(path);
		else
		{
			gitSources.delete(key); gitSources.set(key, cached);
			sources.set(path, Buffer.from(cached));
		}
	}
	if(missing.length === 0) return sources;
	const expressions = missing.map(path => `${revision}:${path}`);
	const checked = execFileSync("git", [
		"-C", root, "cat-file"
		, "--batch-check=%(objectname) %(objecttype) %(objectsize)"
	], {
		input: `${expressions.join("\n")}\n`, encoding: "utf8"
		, maxBuffer: 16 * 1024 * 1024
		, stdio: ["pipe", "pipe", "pipe"]
	}).trimEnd().split("\n");
	assert.equal(checked.length, missing.length);
	const requests = checked.map((line, index) => {
		const [object, type, sizeText, ...extra] = line.split(" ");
		assert.deepEqual(extra, []); assert.match(object, objectPattern);
		assert.equal(type, "blob", missing[index]);
		assert.match(sizeText, /^(?:0|[1-9][0-9]*)$/u);
		const size = Number(sizeText);
		assert.ok(Number.isSafeInteger(size) && size <= maxObjectBytes
			, `${missing[index]} exceeds the historical source bound`);
		return { expression: expressions[index], object, path: missing[index], size };
	});
	const batches = []; let batch = []; let bytes = 0;
	for(const request of requests)
	{
		if(batch.length && bytes + request.size > maxBatchBytes)
		{ batches.push(batch); batch = []; bytes = 0; }
		batch.push(request); bytes += request.size;
	}
	if(batch.length) batches.push(batch);
	for(const group of batches)
	{
		const expectedBytes = group.reduce((total, item) => total + item.size, 0);
		const output = execFileSync("git", ["-C", root, "cat-file", "--batch"], {
			input: `${group.map(item => item.expression).join("\n")}\n`
			, maxBuffer: expectedBytes + group.length * 256 + 1024
			, stdio: ["pipe", "pipe", "pipe"]
		});
		let offset = 0;
		for(const request of group)
		{
			const newline = output.indexOf(10, offset);
			assert.ok(newline > offset);
			const [object, type, sizeText, ...extra] = output.subarray(
				offset, newline).toString().split(" ");
			assert.deepEqual(extra, []); assert.equal(object, request.object);
			assert.equal(type, "blob"); assert.equal(Number(sizeText), request.size);
			const start = newline + 1, end = start + request.size;
			assert.ok(end < output.length); assert.equal(output[end], 10);
			const source = Buffer.from(output.subarray(start, end));
			sources.set(request.path, Buffer.from(source));
			const key = `${root}\0${revision}\0${request.path}`;
			gitSources.set(key, source); retainedGitSourceBytes += source.length;
			while(retainedGitSourceBytes > maxCacheBytes)
			{
				const oldest = gitSources.keys().next().value;
				const removed = gitSources.get(oldest);
				gitSources.delete(oldest); retainedGitSourceBytes -= removed.length;
			}
			offset = end + 1;
		}
		assert.equal(offset, output.length);
	}
	return sources;
};
