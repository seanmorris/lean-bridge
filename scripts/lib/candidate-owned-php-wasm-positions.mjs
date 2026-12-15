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
		[
			"seanmorris/lean-bridge"
			, "workflow_dispatch"
			, ".github/workflows/owned-checked-record-php-wasm.yml"

			, origin.run
			, origin.attempt
			, origin.job
			, "Owned checked records in PHP-Wasm"]);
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
		assert.deepEqual(row.packages, [
			pkg("composer", component, "1.0.0"), pkg("npm", "@" + component, "1.0.0")
			, pkg("npm", "@lean-bridge/php-wasm-copied-runtime", runtime.version)]);
		// Embedded/Composer x startup/lazy x strict/weak, separately in both hosts.
		const checks = Array(8).fill(full ? 246 : 4);
		assert.deepEqual(row.checks, {node: checks, chromium: checks});
	}
	assert.equal(handoffs.size, 4, "Each author and API mode needs its own package set");
	assert.equal(runtimeVersions.size, 1, "Every route must use the same verified runtime");
	return ["ordinary-source", "reviewed-ir"].flatMap(path =>
		positions.map(position => ["php-wasm", "checked-record", path, position].join("/")));
}

/**
 * Bind the resource, subtype and erased-field projections to the very same accepted installations.
 *
 * @param raw - Bytes of the retained receipt.
 * @param shapeRaw - Evidence for the published binding shape.
 * @param proofRaw - Evidence for proof erasure at the public boundary.
 * @param origin - Verified producer and upload identities.
 */
export function ownedPhpWasmAllPositions(raw, shapeRaw, proofRaw, origin)
{
	const keys = ownedPhpWasmPositions(raw, origin), r = JSON.parse(raw);
	const parse = (bytes, digest) => {
		assert.match(digest, sha); assert.equal(sha256(bytes), digest);
		const obj = JSON.parse(bytes); assert.equal(bytes.toString(), canonicalJson(obj)); return obj;
	};
	const s = parse(shapeRaw, origin.shapes), p = parse(proofRaw, origin.proof);
	assert.deepEqual([s.schemaVersion,s.scope,s.candidate,s.accepted,s.originalReport],
		[1,"owned-php-wasm-installed-shapes",origin.candidate,origin.receipt,origin.report]);
	assert.deepEqual([p.schemaVersion,p.scope,p.candidate,p.accepted,p.shapes],
		[1,"owned-php-wasm-installed-proof-field",origin.candidate,origin.receipt,origin.shapes]);
	for(const obj of [s,p]) assert.deepEqual(obj.rows.map(v=>v.route).sort(),routes);
	const digest = value => assert.match(value,sha);
	for(const client of [s.callers.full,s.callers["result-only"],s.callers.contexts]) digest(client);
	for(const row of r.producer.routes)
	{
		const route=row.route, full=route.endsWith("-full"), a=s.rows.find(v=>v.route===route), b=p.rows.find(v=>v.route===route);
		assert.deepEqual([a.receipt,b.receipt,b.binding,b.caller],[row.receiptSha256,row.receiptSha256,a.binding,s.callers[full?"full":"result-only"]]);
		for(const v of [a.binding,a.contexts,a.peerReceipt,a.program,a.runner,a.runtime,b.tree,b.api,b.phpClass,b.composer,b.npm]) digest(v);
		assert.notEqual(a.peerReceipt,a.receipt);assert.notEqual(b.composer,b.npm);
		assert.deepEqual([a.node,a.chromium,a.checks,a.rejections],[32,32,full?194:31,full?45:12]);
		const sites={parameter: "serial/0",result: "newTicket/result"};
		assert.deepEqual(a.sites,full?{...sites,resourceField: "Claim.holder",subtypeField: "Grant.weight"}:sites);
		assert.deepEqual([b.source,b.record,b.erased,b.fields,b.constructor],
			["65226b9f8cafb1ff9e5c54dd680efc2939158fd9c4be1da2aaf8c069c1e1eb89","lean:OwnedCheckedRecords.Claim","bounded",["holder","quota"],full?"OwnedCheckedRecords.mkClaim":null]);
		assert.deepEqual(b.callback,full?{
			export: "lean:OwnedCheckedRecords.withClaimCallback"
			, callback: "bridge:Callbackb2d3d6fd4e031785f278"
			, argument: "proved Claim",reply: "OwnedCheckedRecords.mkClaim"}:null);
	}
	assert.equal(new Set(s.rows.map(v=>v.runtime)).size,1); assert.equal(new Set(p.rows.map(v=>v.tree)).size,4);
	for(const author of ["ordinary-source","reviewed-ir"])
	{
		for(const pos of ["parameter","result","field"]) keys.push(["php-wasm","resource",author,pos].join("/"));
		for(const shape of ["subtype","proof"]) keys.push(["php-wasm",shape,author,"field"].join("/"));
		for(const pos of ["callback-parameter","callback-result"]) keys.push(["php-wasm","proof",author,pos].join("/"));
	}
	return keys;
}

/**
 * Only the current candidate's exact hosted job can supply positions to its release ledger.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read retained evidence by name.
 */
export function addOwnedPhpWasmCells(exact,ledger,read)
{
	const pin=ledger.ownedPhpWasm;if(!pin) return 0;
	const {origin,voComment}=pin;
	assert.deepEqual([ledger.candidate,origin.candidate,origin.run,origin.job,origin.attempt],
		["226b7fe8db2bfef130b0587bcfabd9b218e1f759","226b7fe8db2bfef130b0587bcfabd9b218e1f759",48194794341,147931636462,1]);
	assert.ok(positive(voComment));
	const keys=ownedPhpWasmAllPositions(read("owned-php-wasm"),read("owned-php-wasm-shapes"),read("owned-php-wasm-proof"),origin);
	assert.equal(new Set(keys).size,24);
	for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys)
	{
		const shape=k.split("/")[1],evidence=shape==="checked-record"?"owned-php-wasm":shape==="proof"?"owned-php-wasm-proof":"owned-php-wasm-shapes";
		exact.set(k,{evidence,voComment});
	}
	return keys.length;
}
