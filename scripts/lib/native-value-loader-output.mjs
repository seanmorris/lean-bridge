/** @file Require the collection caller's own loader observations to agree with its SDK before comparing its check counts. */
import assert from "node:assert/strict";
import {realpath} from "node:fs/promises";
import {basename,join} from "node:path";
/**
 * Normalize machine-specific absolute paths only after resolving and checking each provider.
 *
 * @param stdout - Actual caller output.
 * @param sdk - Expected SDK at this stage.
 * @param names - Expected library filenames.
 * @param summary - Pinned first line containing all four operation counts.
 */
export async function collectionOutput(stdout,sdk,names,summary)
{
	assert.ok(stdout.endsWith("\n"));const [first,...lines]=stdout.slice(0,-1).split("\n");assert.equal(first,summary);
	const files=await Promise.all(lines.map(async line=>{
		assert.ok(line.startsWith("library:/"));const path=await realpath(line.slice(8));
		assert.equal(path,join(sdk,"lib",basename(path)),"Caller used a foreign library");return basename(path);
	}));
	assert.deepEqual(files.sort(),names.toSorted());return first+"\n";
}
