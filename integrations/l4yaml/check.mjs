/** @file Compare upstream Lean FFI output with the separately installed Python package. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { scenarios } from "../../site-smgen/l4yaml/scenarios.mjs";

const [oracle, release] = process.argv.slice(2).map(p => resolve(p));
const cases = JSON.parse(readFileSync(new URL("cases.json", import.meta.url)));
const inputs = mkdtempSync(join(oracle, "cases-"));
const examples = scenarios.flatMap(s => s.variants.map(([, input]) => input));
const paths = [...cases.map(([, , input]) => input), ...examples].map((input, i) => {
	const file = join(inputs, i + ".yaml");
	writeFileSync(file, input);
	return file;
});
const output = execFileSync("lake", ["env", "lean", "--run", "Oracle.lean", ...paths], {
	cwd: oracle, encoding: "utf8"
});
const rows = output.trim().split("\n").map(line => JSON.parse(line));
const browser = rows.splice(cases.length);
assert.equal(browser.length, examples.length);
assert.deepEqual(browser.map(([indexed]) => indexed),
	JSON.parse(readFileSync(new URL("../../site-smgen/l4yaml/expected.json", import.meta.url))));
const expected = rows.map(([indexed]) => indexed);
const safeDifferences = cases.flatMap(([name], i) =>
	JSON.stringify(rows[i][0]) === JSON.stringify(rows[i][1]) ? [] : [name]);
assert.equal(expected.length, cases.length);
assert.deepEqual({ expected, safeDifferences }, JSON.parse(readFileSync(new URL("reference.json", import.meta.url))));
for(const [i, [name, kind]] of cases.entries())
	assert.equal(expected[i][0], kind, name);

if(!release)
{
	console.log(JSON.stringify({ expected, safeDifferences }, null, 2));
	process.exit(0);
}
const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(release, "package-set-receipt.json") });
const wheel = receipt.packages.find(p => p.ecosystem === "pypi" && p.name === "yaml-pilot");
assert.equal(wheel.artifacts.length, 1);
const [archive] = wheel.artifacts;
const work = mkdtempSync(join(release, "../consumer-"));
execFileSync("python3", ["-m", "pip", "install", "--no-index", "--no-deps", "--target", work, join(release, archive.path)],
	{ cwd: work });
copyFileSync(new URL("consumer.py", import.meta.url), join(work, "consumer.py"));
const notice = readFileSync(join(oracle, "LICENSE"));
const licenseSha256 = createHash("sha256").update(notice).digest("hex");
const notices = join(work, "yaml_pilot-0.1.0.dist-info/licenses/source-notices");
assert.deepEqual(readFileSync(join(notices, licenseSha256 + ".txt")), notice);
const run = documents => JSON.parse(execFileSync("python3", ["-E", "-S", "consumer.py"], {
	cwd: work, input: JSON.stringify(documents), encoding: "utf8"
	, env: { PATH: process.env.PATH }
}));
const actual = run(cases.map(row => row[2]));
assert.deepEqual(actual, expected);
assert.deepEqual(run(examples), browser.map(([indexed]) => indexed));

// These outputs intentionally differ from the unpatched reference for some keys.
const { documents } = JSON.parse(readFileSync(new URL("backport.json", import.meta.url)));
assert.ok(documents.length > 0);
const keys = run(documents.map(document => document.input));
assert.deepEqual(keys, documents.map(document => document.pilot));
const accepted = keys.filter(([tag]) => tag === "ok");
assert.deepEqual(run(accepted.map(([, text]) => text)), accepted);
console.log(JSON.stringify({
	receipt: result.receiptSha256, archive, licenseSha256
	, cases: cases.length
	, guideExamples: examples.length
	, mappingKeys: keys.length
	, safeDifferences, actual
}, null, 2));
