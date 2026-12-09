/** @file Bind a replay of the owned checked-record PHP-Wasm archive to its exact release cases. */
import assert from "node:assert/strict";
import {canonicalJson, sha256} from "../../src/capsule/node.mjs";

const sha = /^[a-f0-9]{64}$/u;
const positive = n => Number.isSafeInteger(n) && n > 0;
const routes = ["ordinary-full", "ordinary-result-only", "reviewed-full", "reviewed-result-only"];
const positions = ["parameter", "result", "field", "callback-parameter", "callback-result"];

/**
 * Validate a compact produced by check-php-wasm-candidate after its original
 * ZIP, package archives, independent rebuilds, host runs and compiler inputs
 * were verified. Caller supplies the original identities, not claims read from
 * the receipt under test. Returns exact case keys; never modifies a ledger.
 *
 * @param raw - Original canonical acceptance.json bytes.
 * @param origin - Independently pinned candidate, hosted identities and digests.
 */
export function ownedPhpWasmPositions(raw, origin)
{
	const r = JSON.parse(raw);
	assert.equal(raw.toString(), canonicalJson(r));
	assert.match(origin.candidate, /^[a-f0-9]{40}$/u);
	assert.match(origin.receipt, sha);
	assert.equal(sha256(raw), origin.receipt, "Unrecognized compact receipt");
	assert.deepEqual([r.schemaVersion, r.scope, r.candidate],
		[1, "php-wasm-owned-checked-records", origin.candidate]);
	const h = r.hosted, p = r.producer, a = h.artifact;
	assert.ok([origin.run, origin.job, origin.attempt, origin.upload, origin.bytes].every(positive));
	assert.match(origin.archive, sha);
	assert.deepEqual([h.repository, h.event, h.workflow, h.runId, h.runAttempt, h.job.id, h.job.name],
		["seanmorris/lean-bridge", "workflow_dispatch", ".github/workflows/owned-checked-record-php-wasm.yml",
			origin.run, origin.attempt, origin.job, "Owned checked records in PHP-Wasm"]);
	assert.deepEqual([a.name, a.id, a.bytes, a.sha256, a.apiDigest],
		["owned-checked-record-php-wasm-" + origin.candidate, origin.upload, origin.bytes, origin.archive, "sha256:" + origin.archive]);
	assert.equal(h.url, "https://github.com/seanmorris/lean-bridge/actions/runs/" + origin.run);
	assert.deepEqual([p.schemaVersion, p.kind, p.lane, p.producerCommit, p.tests],
		[1, "owned-checked-record-hosted-replay", "php-wasm", origin.candidate, 5]);
	assert.match(origin.report, sha); assert.match(origin.tap, sha);
	assert.deepEqual([p.reportSha256, p.acceptanceLogSha256], [origin.report, origin.tap]);
	assert.deepEqual(p.routes.map(row => row.route), routes);
	const runtimeVersions = new Set(), handoffs = new Set();
	for(const row of p.routes)
	{
		const [author, ...parts] = row.route.split("-"), mode = parts.join("-");
		const full = mode === "full";
		assert.equal(row.path, "evidence/" + mode + "/" + author + "/handoff");
		assert.equal(row.archives, 3);
		assert.ok(positive(row.archiveBytes)); assert.match(row.receiptSha256, sha);
		handoffs.add(row.receiptSha256);
		const component = "lean-bridge-test/owned-php-wasm-checked-record" + (full ? "" : "-result-only");
		const runtime = row.packages[2];
		assert.match(runtime.version, /^0\.0\.0-copied1\.[a-f0-9]{64}$/u);
		runtimeVersions.add(runtime.version);
		const pkg = (ecosystem, name, version) => ({ecosystem, name, target: "php-wasm", version});
		assert.deepEqual(row.packages, [pkg("composer", component, "1.0.0"), pkg("npm", "@" + component, "1.0.0"),
			pkg("npm", "@lean-bridge/php-wasm-copied-runtime", runtime.version)]);
		// Embedded/Composer x startup/lazy x strict/weak, separately in both hosts.
		const checks = Array(8).fill(full ? 246 : 4);
		assert.deepEqual(row.checks, {node: checks, chromium: checks});
	}
	assert.equal(handoffs.size, 4, "Each author and API mode needs its own package set");
	assert.equal(runtimeVersions.size, 1, "Every route must use the same verified runtime");
	return ["ordinary-source", "reviewed-ir"].flatMap(path =>
		positions.map(position => ["php-wasm", "checked-record", path, position].join("/")));
}
