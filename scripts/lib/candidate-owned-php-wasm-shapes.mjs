/** @file Identify the exact resource and subtype positions exercised by the installed PHP-Wasm callers. */
import assert from "node:assert/strict";
import {canonicalJson, sha256} from "../../src/capsule/node.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";

const prefix = "OwnedCheckedRecords.";
const hash = v => sha256(canonicalJson(v));
const digest = /^[a-f0-9]{64}$/u;
const callers = {
	full: "ca67f744050815ecb10a84867045a9718aed20debeb08888c681bc5c95fd69d3",
	"result-only": "152b726f3f1308cb88faf56de0da49abd965775eada7ed8015524e7894bdd2f8",
	contexts: "2bfb8fcae2fc04f1941d10a8b151c99d63e4805ad885dd133c2d97d2032d9638"
};
const one = (a, check) => { const hits = a.filter(check); assert.equal(hits.length, 1); return hits[0]; };
const named = (m, name) => one(m.exports, v => v.bindingId === "lean:" + prefix + name && v.name === prefix + name);
const ticket = t => assert.deepEqual([t.kind, t.name, t.lean], ["resource", prefix + "Ticket", prefix + "Ticket"]);

/**
 * Require the compiled public signature, not a nested Ticket somewhere in the model.
 * @param model - Model bound to the installed and reproduced package set.
 * @param full - Whether echoClaim and echoGrant are public here.
 */
export function ownedPhpWasmModelSites(model, full) {
	const reader = named(model, "serial");
	assert.equal(reader.parameters.length, 1);
	ticket(reader.parameters[0].type); ticket(named(model, "newTicket").result);
	const sites = {parameter: "serial/0", result: "newTicket/result"};
	if(!full) return sites;
	for(const [type, field] of [["Claim", "holder"], ["Grant", "weight"]]) {
		const fn = named(model, "echo" + type);
		assert.equal(fn.parameters.length, 1);
		for(const [incoming, graph] of [[true, fn.parameters[0].type], [false, fn.result]]) {
			assert.equal(graph.kind, "owned-graph");
			// Incoming records run a checked constructor. Lean's returned value is already proved.
			if(incoming) assert.deepEqual([graph.root.kind, graph.root.base.name, graph.root.predicate],
				["refinement", prefix + type, {constructor: prefix + "mk" + type, kind: "checked-record"}]);
			else assert.deepEqual([graph.root.kind, graph.root.name], ["reference", prefix + type]);
			const rec = one(graph.types, t => t.kind === "record" && t.name === prefix + type);
			const member = one(rec.fields, f => f.name === field && f.projection === prefix + type + "." + field);
			if(field === "holder") ticket(member.type);
			else assert.deepEqual([member.type.kind, member.type.base.kind, member.type.base.lean, member.type.predicate],
				["refinement", "primitive", "Nat", {kind: "subtype", constructor: incoming ? prefix + "checkedPositive" : null}]);
		}
	}
	return {...sites, resourceField: "Claim.holder", subtypeField: "Grant.weight"};
}

/**
 * Supplement the full independent hosted replay (which checks archive bytes, copied runtime,
 * source-free execution, host identities, permutations and provenance). No ledger credit here.
 * @param accepted - Original accepted PHP-Wasm candidate receipt.
 * @param aggregate - Exact retained aggregate report bytes.
 * @param original - Read a tracked source file at the authenticated candidate.
 */
export function deriveOwnedPhpWasmShapes(accepted, aggregate, original) {
	const p = accepted.producer, report = JSON.parse(aggregate), rows = [];
	assert.equal(aggregate.toString(), canonicalJson(report));
	assert.equal(sha256(aggregate), p.reportSha256);
	assert.deepEqual([accepted.scope, p.lane, p.producerCommit, report.profile],
		["php-wasm-owned-checked-records", "php-wasm", accepted.candidate, "installed-owned-checked-record-php-wasm"]);
	assert.deepEqual(report.reports.map(r => r.mode), ["full", "result-only"]);
	for(const [name, source] of Object.entries(callers)) {
		const suffix = name === "contexts" ? "php-wasm-contexts" : (name === "full" ? "" : "result-only-") + "php-wasm";
		assert.equal(sha256(original("tests/fixtures/structured-types/owned-checked-record-" + suffix + ".php")), source);
	}
	for(const entry of report.reports) {
		const {mode} = entry, full = mode === "full";
		assert.deepEqual(entry.observations.map(o => o.reviewed), [false, true]);
		for(const o of entry.observations) {
			const ctx = o.crossRuntime, peer = ctx.peer, author = o.reviewed ? "reviewed" : "ordinary", route = author + "-" + mode;
			const seen = one(p.routes, r => r.route === route);
			assert.equal(seen.receiptSha256, hash(o.packageSetReceipt));
			assert.equal(exchangeBindingHash(o.model.bindingIr), o.model.bindingIrSha256);
			assert.deepEqual([o.consumerSha256, ctx.consumerSha256], [callers[mode], callers.contexts]);
			assert.equal(o.independentlyRebuiltExactly, true); assert.equal(peer.independentlyRebuiltExactly, true);
			assert.equal(ctx.authorRemoved, true); assert.equal(ctx.sourceFreeInstallation, true);
			assert.notEqual(o.model.component.id, peer.model.component.id);
			assert.deepEqual([o.receipt.runtimeIdentity, peer.receipt.runtimeIdentity], [entry.runtimeIdentity, entry.runtimeIdentity]);
			assert.deepEqual(seen.checks, Object.fromEntries(["node", "chromium"].map(h => [h, Array(8).fill(full ? 246 : 4)])));
			const sites = ownedPhpWasmModelSites(o.model, full);
			ownedPhpWasmModelSites(peer.model, false);
			const permutations = ctx.browser.observations.flatMap(b => b.executions);
			for(const runs of [ctx.executions, permutations]) {
				assert.equal(runs.length, 32);
				assert.equal(new Set(runs.map(v => JSON.stringify([v.arrangement,v.loading,v.peerMode,v.order,v.strict]))).size, 32);
				for(const run of runs) for(const phase of [run.first, run.refreshed]) {
					assert.deepEqual(phase.observed, {mode, checks: full ? 194 : 31, rejections: full ? 45 : 12,
						lateRejections: full ? 30 : 0, contextIsolation: true, staleContextRejected: true, independentRetains: true, phpBits: 32});
					assert.equal(phase.snapshot.liveIdentities, 0);
				}
			}
			const peerReceipt = hash(peer.packageSetReceipt);
			assert.notEqual(peerReceipt, seen.receiptSha256);
			for(const sha of [o.model.bindingIrSha256, entry.runtimeIdentity, ctx.programSha256, ctx.runnerSha256]) assert.match(sha, digest);
			rows.push({route, sites, receipt: seen.receiptSha256, peerReceipt, binding: o.model.bindingIrSha256,
				runtime: entry.runtimeIdentity, contexts: hash(ctx), runner: ctx.runnerSha256, program: ctx.programSha256,
				node: ctx.executions.length, chromium: permutations.length, checks: full ? 194 : 31, rejections: full ? 45 : 12});
		}
	}
	assert.equal(new Set(rows.map(r => r.receipt)).size, 4);
	assert.equal(new Set(rows.map(r => r.runtime)).size, 1);
	return {schemaVersion: 1, scope: "owned-php-wasm-installed-shapes", candidate: accepted.candidate,
		accepted: hash(accepted), originalReport: p.reportSha256, callers, rows};
}
