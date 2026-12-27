/**
 * Test the retained hosted zero-payload Java/Kotlin archive.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
	preloadZeroPayloadHostedOriginals
} from "./helpers/zero-payload-checked-record-hosted-evidence-sources.mjs";
import {
	checkZeroPayloadJvmEvidence, zeroPayloadJvmEvidence, zeroPayloadJvmReplayTimeout
} from "./helpers/zero-payload-checked-record-jvm-evidence.mjs";

test("JVM source batches reject paths outside the archive boundary", () => {
	const revision = "a6173cade3bbe158baa1a5695e3e93e1037359b0";
	for(const path of ["README.md", "tests/../package.json", "tests/a\nHEAD:package.json"])
		assert.throws(() => preloadZeroPayloadHostedOriginals(revision, [path])
			, { code: "ERR_ASSERTION" });
});

test("hosted zero-payload Java/Kotlin archive authenticates every retained route", {
	timeout: zeroPayloadJvmReplayTimeout
}, async () => {
	const result = await checkZeroPayloadJvmEvidence();
	assert.equal(result.hostedAcceptance, true);
	assert.equal(result.supportPromoted, false);
	assert.equal(result.accepted.length, 4);
	assert.equal(result.files.length, 1888);
});

for(const target of [
	"ordinary-source/records/report.json"
	, "sources/producer/src/analyze/NativeExports.lean"
	, "hosted/artifact.zip.parts/0002.part"
]) test(`hosted zero-payload Java/Kotlin archive rejects changed ${target}`, {
	timeout: 120_000
}, async () => {
	await assert.rejects(checkZeroPayloadJvmEvidence(async path => {
		const bytes = await readFile(path);
		if(path === `${zeroPayloadJvmEvidence}/${target}`) bytes[0] ^= 1;
		return bytes;
	}), error => error.code === "ERR_ASSERTION" && error.message.split("\n")[0] === target);
});
