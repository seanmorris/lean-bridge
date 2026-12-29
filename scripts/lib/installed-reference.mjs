/** @file Join the remaining installed release positions to the public clients that exercised them. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { installedType } from "./installed-reference-types.mjs";

const manifest = "docs/evidence/installed-reference-f3376a0.json";
const digest = "fd0f43626b22457b62ebbb17b97f85870c2e4942a1dd19434679b5d4ff900756";
const idsDigest = "606851b6e3cafe1b47fe24aeb941e90f590c2dbbc4aa6ce668762d7c9dd762ab";
const read = path => readFile(new URL("../../" + path, import.meta.url));

/**
 * Recheck each ID against the full process audit. A matching count cannot
 * establish the author route, caller or delivery position.
 *
 * @param record Pinned inventory of previously unreviewed positions.
 * @param index Detailed process audit reconstructed from the installed reports.
 */
export function checkAttribution(record, index)
{
	const ids = Object.keys(record.positions).sort();
	assert.equal(ids.length, 594);
	assert.equal(sha256(canonicalJson(ids)), idsDigest);
	assert.equal(record.pendingIdsSha256, idsDigest);
	const pending = new Set(ids);
	for(const [group, members] of Object.entries(index.cases))
		for(const id of members)
			if(Object.hasOwn(record.positions, id))
			{
				assert.equal(record.positions[id], group, id);
				assert.ok(record.groups[group] && pending.delete(id), id);
			}
	assert.equal(pending.size, 0, "Missing installed release positions");
}

/**
 * Check archive digests in their original upload records, including older
 * producers that used artifact/zip instead of upload/digest.
 *
 * @param value Decoded producer or installer record.
 * @param found Collected archive identities.
 */
function collectUploads(value, found)
{
	if(!value || typeof value !== "object") return;
	const id = value.id ?? value.upload ?? value.artifact;
	const hash = value.digest ?? value.zip;
	if(Number.isSafeInteger(id) && typeof hash === "string" && /^(?:sha256:)?[a-f0-9]{64}$/u.test(hash))
		found.set(String(id), hash.replace(/^sha256:/u, ""));
	for(const [key, child] of Object.entries(value))
		if(!/control|historical|previous/u.test(key)) collectUploads(child, found);
}

/**
 * A caller is accepted only if its exact bytes match a digest recorded by
 * the specified build or installation. Never substitute a similarly named fixture.
 *
 * @param suite Named set of program, package and receipt bindings.
 * @param bytes Verified receipt and client buffers.
 */
export function checkClients(suite, bytes)
{
	const found = new Map();
	const reports = new Map();
	for(const path of suite.reports)
	{
		const raw = bytes.get(path);
		const text = (path.endsWith(".gz") ? gunzipSync(raw, { maxOutputLength: 16 << 20 }) : raw).toString();
		reports.set(path, text);
		collectUploads(JSON.parse(text), found);
	}
	assert.ok(Object.keys(suite.clients).length && Object.keys(suite.uploads).length);
	for(const [client, report] of Object.entries(suite.clients))
		assert.ok(reports.get(report)?.includes('"' + sha256(bytes.get(client)) + '"'), client);
	for(const [id, hash] of Object.entries(suite.uploads)) assert.equal(found.get(id), hash, id);
}

/**
 * Rebuild the scoped observations. Compiler and package claims are limited to
 * the historical release whose clean builds and independent calls are replayed.
 *
 * @param index Detailed, reconciled process index for the repaired product.
 */
export async function installedReference(index)
{
	const raw = await read(manifest);
	assert.equal(sha256(raw), digest);
	const record = JSON.parse(raw);
	checkAttribution(record, index);
	const { revision, positions } = record;
	assert.equal(revision, "f3376a057d6bef9e0a88ea157d7e21c4245dfcf9");
	const bytes = new Map();
	for(const [path, hash] of Object.entries(record.sha256))
	{
		const contents = await read(path);
		assert.equal(sha256(contents), hash, path);
		bytes.set(path, contents);
	}
	const common = [manifest, "scripts/lib/installed-reference.mjs", "scripts/lib/installed-reference-types.mjs", "tests/helpers/installed-reference-tests.mjs"];
	const pins = new Map(await Promise.all(common.map(async path => [path, sha256(await read(path))])));
	const references = [], observations = [];
	for(const [profile, suites] of Object.entries(record.clients))
	{
		const id = "installed-repair-" + profile;
		const files = new Set(common), artifacts = new Map(), rows = new Map();
		for(const suite of Object.values(suites))
		{
			checkClients(suite, bytes);
			for(const path of [...suite.reports, ...Object.keys(suite.clients)]) files.add(path);
			for(const [upload, sha] of Object.entries(suite.uploads)) artifacts.set(upload, sha);
		}
		for(const [cell, group] of Object.entries(positions))
		{
			const [host, shape, path, slot] = cell.split("/");
			if(host !== profile) continue;
			files.add(record.groups[group]);
			const key = [id, shape, path].join("-");
			if(!rows.has(key)) rows.set(key, { shape, path, types: {} });
			rows.get(key).types[slot] = installedType(profile, shape, slot).type;
		}
		assert.ok(rows.size);
		references.push({
			id, kind: "installed", revision
			, command: "node scripts/compare-package-repair-coverage.mjs --check --process-audits --reference-review"
			, scope: "Installed " + profile + " callers on both author routes at f3376a0. The reference records the public values used by these clients."
			, files: [...files].sort().map(path => ({ path, sha256: pins.get(path) ?? record.sha256[path] }))
			, artifacts: [...artifacts].map(([upload, sha256]) => ({ path: id + "/" + upload + ".zip", sha256 }))
		});
		for(const [key, { shape, path, types }] of rows)
		{
			const slots = Object.keys(types);
			const stages = {
				analysis: path === "ordinary-source" ? "Checked the source route of the installed example." : "Checked the reviewed IR route of the installed example."
				, generation: "Matched the public API used by the downstream client."
				, compilation: "Verified the compiled Lean release record."
				, packaging: "Matched the installed delivery to the retained package records."
				, installedExecution: "Matched this position to its audited consumer process."
			};
			observations.push({
				id: key, profiles: [profile], shapes: [shape], positions: slots, path
				, scope: "Public " + profile + " calls on " + path + " in the f3376a0 release."
				, hostTypes: { [shape]: types }
				, conversionNotes: { [shape]: installedType(profile, shape, slots[0]).note }
				, stages: Object.fromEntries(Object.entries(stages).map(([stage, note]) =>
					[stage, { state: "passed", evidence: [id], note }]))
				, limitations: ["Only the signatures exercised by these installed clients. Recheck later releases independently."]
			});
		}
	}
	assert.equal(references.length, 12);
	assert.equal(observations.reduce((n, row) => n + row.positions.length, 0), 594);
	return { references, observations, positions: new Set(Object.keys(positions)) };
}

/**
 * Check that the expanded reference still agrees with each reviewed record.
 *
 * @param document Current type-surface inventory.
 * @param index Authenticated process audit.
 */
export async function checkInstalledReference(document, index)
{
	const { references, observations } = await installedReference(index);
	const selected = row => row.id.startsWith("installed-repair-");
	assert.deepEqual(document.evidence.filter(selected), references);
	assert.deepEqual(document.observations.filter(selected), observations);
}
