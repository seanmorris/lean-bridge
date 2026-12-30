/**
 * Check the recorded Chromium evidence. No browser, PHP or toolchain is used.
 *
 * The record of each route must be, byte for byte, the record the same
 * callers gave on Node in ../php-wasm/evidence. ../php-wasm/verify.mjs
 * checks that record value by value, against its own table and against the
 * FFI evidence. This verifier adds what belongs to the browser.
 *
 * The first argument is the evidence directory, which defaults to the one
 * beside this file. A second directory, if given, holds the records a replay
 * wrote. Those must equal the recorded ones.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const here = import.meta.dirname;
const reference = join(here, "../php-wasm/evidence");
const root = resolve(process.argv[2] ?? join(here, "evidence"));
const replay = process.argv[3] === undefined ? null : resolve(process.argv[3]);
const names = ["ordinary", "reviewed"];
const text = (directory, name) => readFileSync(join(directory, name), "utf8");
const json = (directory, name) => JSON.parse(text(directory, name));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

/**
 * Name the parts of two records that differ.
 *
 * @param before - Text of the expected record.
 * @param after - Text of the record at hand.
 */
const parts = (before, after) => {
	const [left, right] = [JSON.parse(before), JSON.parse(after)];
	return Object.keys({ ...left, ...right }).filter(key => JSON.stringify(left[key]) !== JSON.stringify(right[key])).join(", ");
};
// Requests the page's origin could not answer. Each is PHP looking for an
// extension that the case had deliberately not registered, first under its
// name and then with PHP's own suffix added.
const unanswered = ["copies", "views"].flatMap(role => [`/php-wasm/php8.4-vo_${role}.so`, `/php-wasm/php8.4-vo_${role}.so.so`]);
let counts = null;

for(const route of names)
{
	const kept = text(root, `${route}.json`);
	const onNode = text(reference, `${route}.json`);
	if(kept !== onNode) assert.fail(`The ${route} Chromium record differs from the Node record in: ${parts(onNode, kept)}`);
	const record = JSON.parse(kept), host = json(root, `${route}-host.json`), nodeHost = json(reference, `${route}-host.json`);
	assert.equal(record.route, route);
	assert.equal(host.route, route);

	// What ran, counted from the record itself.
	const checks = Object.values(record.suites).reduce((sum, suite) => sum + suite.checks, 0);
	const refusals = Object.values(record.suites).reduce((sum, suite) => sum + suite.rejected, 0);
	const seen = { checks, refusals, loading: record.loading.length, faults: record.faults.length, alone: record.alone.length };
	assert.deepEqual(counts ?? seen, seen);
	counts = seen;
	for(const suite of ["copies", "dictionaries", "integers", "views"])
		assert.deepEqual(record.suites[suite].runs, ["startup strict", "startup weak", "lazy strict", "lazy weak"], suite);
	assert.deepEqual(record.suites.layout.runs, ["startup", "lazy"]);

	// The browser.
	assert.deepEqual([host.browser.name, host.browser.headless], ["chromium", true]);
	assert.match(host.browser.version, /^\d+\.\d+\.\d+\.\d+$/u);
	assert.ok(host.browser.userAgent.includes(`HeadlessChrome/${host.browser.version}`));
	// PhpWeb needs a secure context. It does not need cross-origin isolation.
	assert.deepEqual([host.browser.secureContext, host.browser.crossOriginIsolated], [true, false]);
	assert.match(host.playwright, /^\d+\.\d+\.\d+$/u);
	assert.match(host.node, /^v\d+\.\d+\.\d+$/u);
	// The same php-wasm package and the same PHP binary as the Node run.
	assert.equal(host.phpWasm, "php-wasm 0.1.0");
	assert.equal(host.php, "8.4.1");
	assert.deepEqual(host.phpBinary, nodeHost.phpBinary);
	assert.equal(host.page, sha256(readFileSync(join(here, "page.mjs"))));
	// One instance for each case, as on Node, and one for the check that an
	// early error event does not decide how a run ended.
	assert.equal(host.instances, nodeHost.instances + 1);
	assert.deepEqual(host.earlyErrorEvent, { exit: 0, crash: null, returned: true, stdout: "ran" });
	assert.deepEqual(host.unanswered, unanswered);
	// The same limit of the JavaScript engine as on Node.
	assert.deepEqual(host.freeingNestedArrays, nodeHost.freeingNestedArrays);
	// Over plain http the page is no secure context, and PHP does not run.
	assert.equal(host.insecureOrigin.secureContext, false);
	assert.equal(host.insecureOrigin.outcome, "TypeError: Cannot read properties of undefined (reading 'request')");
}
assert.deepEqual(json(root, "ordinary-host.json").browser, json(root, "reviewed-host.json").browser);

let report = `${counts.checks} checks and ${counts.refusals} refusals per route, equal to the Node record byte for byte`;
report += `; ${counts.loading} loading arrangements; ${counts.faults} abrupt ends`;
report += `; Chromium ${json(root, "ordinary-host.json").browser.version}`;

if(replay !== null)
{
	// A replay must reproduce the record byte for byte.
	let compared = 0;
	for(const route of names)
	{
		if(!existsSync(join(replay, `${route}.json`))) continue;
		const kept = text(root, `${route}.json`), again = text(replay, `${route}.json`);
		if(again !== kept) assert.fail(`The ${route} replay differs in: ${parts(kept, again)}`);
		const host = json(root, `${route}-host.json`), replayed = json(replay, `${route}-host.json`);
		assert.deepEqual(replayed.unanswered, host.unanswered);
		assert.deepEqual(replayed.insecureOrigin, host.insecureOrigin);
		assert.deepEqual(replayed.earlyErrorEvent, host.earlyErrorEvent);
		report += `; ${route} replayed in Chromium ${replayed.browser.version} in ${replayed.seconds} s`;
		if(replayed.phpBinary.sha256 !== host.phpBinary.sha256) report += ", another PHP binary";
		if(JSON.stringify(replayed.freeingNestedArrays) !== JSON.stringify(host.freeingNestedArrays)) report += `, nested arrays: ${JSON.stringify(replayed.freeingNestedArrays)}`;
		compared++;
	}
	assert.ok(compared > 0, "The replay directory holds no record");
	report += "; replay matches";
}
console.log(`Verified PHP-Wasm in Chromium: ${report}`);
