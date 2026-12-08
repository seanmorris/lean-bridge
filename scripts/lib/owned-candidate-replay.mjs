/** @file Stream candidate ZIPs and cross-check relocated managed consumers against the handoff. */
import assert from "node:assert/strict";
import { candidateApiArgs } from "./candidate-gh-api.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { ownedCheckedRecordHostedLanes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";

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
	const args = candidateApiArgs("artifacts/"+artifact.id+"/zip");
	const child = spawn("gh",args,{ stdio: ["ignore", "pipe", "inherit"], timeout: 300_000 });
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
 * @param profile - Managed packaging group, including WIT.
 * @param entry - Hosted route report.
 * @param row - Independently replayed route.
 * @param receipt - Verified package set for that route.
 */
export function assertManagedCandidateRoute(profile, entry, row, receipt)
{
	const lane = ownedCheckedRecordHostedLanes[profile];
	assert.equal(lane.kind, "managed");
	assert.equal(entry.route, row.route);
	assert.deepEqual(Object.keys(row.checks).toSorted(), lane.profiles.toSorted());
	const resultOnly = row.route.endsWith("-result-only"), repeated = {};
	for(const host of lane.profiles)
	{
		const count = row.checks[host];
		assert.ok(Number.isSafeInteger(count) && count > 0);
		if(resultOnly) assert.equal(count, host === "wit-wasi" ? 14 : 4, "Incomplete result-only "+host+" consumer");
		const label = "owned-checked-record-" + (resultOnly ? "result-only-" : "") + host;
		repeated[host] = {checks: count, stdout: label + ":" + count + "\n"};
	}
	assert.deepEqual(entry.repeated, repeated);
	const artifacts = receipt.packages.flatMap(pkg => pkg.artifacts);
	assert.ok(artifacts.length > 0);
	const extensions = {dotnet: [".nupkg"], jvm: [".jar",".pom"], php: [".zip"]}[profile];
	if(extensions) assert.deepEqual(artifacts.map(a => extname(a.path)).toSorted(), extensions);
	assert.deepEqual(entry.reassembled.packages.map(({archive, sha256}) => ({path: "archives/" + archive, sha256})),
		artifacts.map(({path, sha256}) => ({path, sha256})));
}

/**
 * Use only routes and receipts that have already passed the hosted output replay.
 *
 * @param profile - Selected managed packaging group.
 * @param root - Extracted packaging directory.
 * @param report - Lane report filename.
 * @param rows - Routes already verified by the shared replay.
 */
export async function verifyManagedCandidateRoutes(profile, root, report, rows)
{
	const { reports } = JSON.parse(await readFile(join(root, report)));
	assert.equal(reports.length, rows.length);
	for(const [i, row] of rows.entries())
	{
		const receipt = JSON.parse(await readFile(join(root, row.path, "package-set-receipt.json")));
		assertManagedCandidateRoute(profile, reports[i], row, receipt);
	}
}
