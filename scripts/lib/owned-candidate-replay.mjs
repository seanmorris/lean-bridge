/** @file Stream candidate ZIPs and cross-check the installed WIT consumer's second execution. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

/**
 * Copy only the number of bytes advertised by the authenticated artifact metadata.
 *
 * @param source - Binary ZIP response.
 * @param output - Destination stream.
 * @param expected - Original artifact size in bytes.
 */
export async function copyCandidateZip(source, output, expected)
{
	/**
	 * Bound bytes in flight and reject truncation at EOF.
	 *
	 * @param chunks - Input buffers.
	 */
	async function* bounded(chunks)
	{
		let bytes = 0;
		for await(const chunk of chunks)
		{
			bytes += chunk.length;
			assert.ok(bytes <= expected, "Candidate ZIP exceeds advertised size");
			yield chunk;
		}
		assert.equal(bytes, expected, "Incomplete candidate ZIP");
	}
	await pipeline(source, bounded, output);
}

/**
 * Download once; the caller then independently verifies the file against the API digest.
 *
 * @param artifact - Authenticated GitHub metadata.
 * @param path - New destination file.
 */
export async function downloadOwnedCandidateZip(artifact, path)
{
	const child = spawn("gh", ["api", "--hostname", "github.com"
		, "repos/seanmorris/lean-bridge/actions/artifacts/" + artifact.id + "/zip"],
	{ stdio: ["ignore", "pipe", "inherit"], timeout: 300_000 });
	try
	{
		const [[code]] = await Promise.all([once(child, "close")
			, copyCandidateZip(child.stdout, createWriteStream(path, {flags: "wx"}), artifact.size_in_bytes)]);
		assert.equal(code, 0, "GitHub artifact download failed");
	}
	finally
	{ child.kill(); }
}

/**
 * Match the relocated executable output and reassembled archive digests to the verified handoff.
 *
 * @param entry - Hosted route report.
 * @param row - Independently replayed route.
 * @param receipt - Verified package set for that route.
 */
export function assertWitCandidateRoute(entry, row, receipt)
{
	assert.equal(entry.route, row.route);
	const count = row.checks["wit-wasi"], resultOnly = row.route.endsWith("-result-only");
	assert.ok(Number.isSafeInteger(count) && count > 0);
	if(resultOnly) assert.equal(count, 14, "Incomplete result-only WIT consumer");
	const label = "owned-checked-record-" + (resultOnly ? "result-only-" : "") + "wit-wasi";
	assert.deepEqual(entry.repeated, { "wit-wasi": { checks: count, stdout: label + ":" + count + "\n" } });
	const artifacts = receipt.packages.flatMap(pkg => pkg.artifacts);
	assert.ok(artifacts.length > 0);
	assert.deepEqual(entry.reassembled.packages.map(({archive, sha256}) => ({path: "archives/" + archive, sha256})),
		artifacts.map(({path, sha256}) => ({path, sha256})));
}

/**
 * Use only routes and receipts that have already passed the hosted output replay.
 *
 * @param root - Extracted packaging directory.
 * @param report - Lane report filename.
 * @param rows - Routes already verified by the shared replay.
 */
export async function verifyWitCandidateRoutes(root, report, rows)
{
	const { reports } = JSON.parse(await readFile(join(root, report)));
	assert.equal(reports.length, rows.length);
	for(const [i, row] of rows.entries())
	{
		const receipt = JSON.parse(await readFile(join(root, row.path, "package-set-receipt.json")));
		assertWitCandidateRoute(reports[i], row, receipt);
	}
}
