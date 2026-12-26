/**
 * Expected PHP-Wasm toolchains for retained reports. Never derive an expectation
 * from the runtime manifest under test.
 *
 * @file
 */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { phpWasmCopiedPins } from "../../src/build/php-wasm-copied-artifacts.mjs";

// The September and October fixtures predate a86ca77. These are the full pins
// from the producer, independent of any subsequent changes to the live compiler.
export const retainedPhpWasmPins = Object.freeze({
	leanCommit: "f3b06c705e6c85f5314019d5d3baab0fec5b580c"
	, patchSetSha256: "743765bf566f43ec2f7b4eb84a85686880b3797efe83bf244d6fc7281e4f85a3"
	, emscriptenVersion: "3.1.68"
	, emscriptenCommit: "ceee49d2ecdab36a3feb85a684f8e5a453dde910"
	, emsdkCommit: "54ef088329e5a329614b3659a579d2ccd31fd621"
	, phpVersion: "8.4.1"
	, phpCommit: "0454901ed1518cfb42bc77ac91728591b58c3e6e"
	, phpWasmVersion: "0.1.0"
	, phpWasmCommit: "bd9a46bf4984bfbdfef4bb6f5b04b7dcd6264c89"
});

/**
 * Read the string-only pin declaration from the same immutable source snapshot
 * that supplied the generator. Reject unfamiliar syntax instead of running it.
 *
 * @param original - Reader bound to the authenticated producer revision.
 */
export const phpWasmProducerPins = original => {
	const source = original("src/build/php-wasm-copied-artifacts.mjs").toString();
	const blocks = [...source.matchAll(/^export const phpWasmCopiedPins = Object\.freeze\(\{\n([^{}]+)\n\}\);$/gmu)];
	assert.equal(blocks.length, 1, "Expected one PHP-Wasm producer pin declaration");
	const entries = blocks[0][1].split(",").map(field => {
		const match = /^([a-zA-Z0-9]+): "([a-zA-Z0-9.]+)"$/u.exec(field.trim());
		assert.ok(match, "Expected literal PHP-Wasm producer pins");
		return [match[1], match[2]];
	});
	assert.deepEqual(entries.map(([key]) => key).sort(), Object.keys(retainedPhpWasmPins).sort());
	return Object.freeze(Object.fromEntries(entries));
};

// Explicit CLI replay accepts only the original report bytes for this route.
// It must not provide a way to submit newly generated reports with old pins.
const octoberReports = {
	fin: {
		ordinary: "abfb927ac57de70659018a9718408c68d38a470b7683aefe4cb97722c013adfe"
		, reviewed: "7c58ab9c6467af9427bab5abe051bb9e1ff14a55290e11e0428d02d48da9aa55"
	}
	, subtype: {
		ordinary: "3288e86cdfa2c746f276085c21460b23a033bc11eb763397a494f99dce7bab30"
		, reviewed: "fa28f40ef8e6442991c8bd2aa8c1f5476cc759e65e7005dab0c0e1ce79df6d75"
	}
	, entry: {
		ordinary: "3116b66a25dc17ffd56e093927b88cde6add6dfb864a36e172514ab413008718"
		, reviewed: "33c59703dce40760f9ba437039b2604b34067cdff7898a6df4e546ba96faa1a0"
	}
};

/**
 * Select the independent expectation for a report checker invocation.
 *
 * @param flag - Live report directory or explicit dated replay.
 * @param kind - Fin, Subtype, or instrumented entry report.
 * @param route - Ordinary or reviewed source.
 * @param bytes - Exact file contents before JSON decoding.
 */
export const phpWasmReportPins = (flag, kind, route, bytes) => {
	if(flag === "--directory") return phpWasmCopiedPins;
	assert.equal(flag, "--replay-20261010");
	assert.equal(sha256(bytes), octoberReports[kind][route], "Expected the original October 10 report");
	return retainedPhpWasmPins;
};
