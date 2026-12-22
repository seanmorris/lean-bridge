/** @file Write reviewable results for each installed family and shared profile. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson, sha256 } from "../../../src/capsule/node.mjs";
import { families } from "./installed-inventory.mjs";

const cases = profile => ["ordinary", "reviewed"].flatMap(route =>
	["intervals", "callbacksubtypes", "borrow", "transfer"].map(name => [profile, route, name].join("/")));

/**
 * Split a complete offline check into eleven family and nine profile files.
 * These record matches and controls, not independent rebuilds or approval.
 *
 * @param out - New report directory.
 * @param report - Checked results from the in-process inventory.
 * @param historical - Whether the inputs are the bundled historical reports.
 */
export async function saveInventory(out, report, historical)
{
	assert.deepEqual(report.issues, []);
	if(!historical) assert.deepEqual(report.archiveOnly, []);
	const { matches, controls } = report.checked;
	const clients = new Map(matches.map(m => [m.label, m]));
	const checks = new Map(controls.map(item => [item.id, item]));
	assert.deepEqual(matches.map(m => m.label).sort(), Object.values(families).flat().flatMap(cases).sort());
	assert.equal(controls.length, 96);
	assert.equal(checks.size, controls.length);
	const files = new Map();
	const scope = historical ? "historical-replay" : "supplied-reports";
	const details = new Map();
	const used = new Set();
	for(const { family, rows } of report.reports)
	{
		const observations = rows.map(row => {
			const label = [row.profile, row.route, row.name].join("/");
			const match = clients.get(label);
			const key = [match.target, row.route, row.name].join("/");
			const control = checks.get(key);
			assert.ok(control?.missingReceipt && control.changedArchives.length, "Incomplete controls for " + key);
			assert.equal(control.stale, row.identity.receiptKind === "archives-only" ? "archive" : "binding");
			assert.ok(!details.has(label), "Duplicate observation: " + label);
			used.add(key);
			const observation = { label, identity: row.identity, match, control };
			details.set(label, observation);
			return observation;
		});
		assert.deepEqual(observations.map(item => item.label).sort(), families[family].flatMap(cases).sort());
		files.set("family-" + family, { family, observations });
	}
	assert.equal(used.size, checks.size);
	if(report.checked.sourceProjectsMatched !== undefined)
		assert.equal(report.checked.sourceProjectsMatched, used.size, "Incomplete source checks");
	const dedicated = Object.values(families).filter(group => group.length > 1).flat();
	assert.deepEqual(report.dedicated.map(item => item.profile).sort(), dedicated.sort());
	for(const { profile, checks: labels } of report.dedicated)
	{
		assert.deepEqual(labels.toSorted(), cases(profile).sort());
		files.set("profile-" + profile, { profile, observations: labels.map(label => details.get(label)) });
	}
	assert.equal(files.size, Object.keys(families).length + dedicated.length);
	await mkdir(out);
	const index = {
		kind: "installed-client-review", schemaVersion: 1, scope
		, independentBuildsVerified: false, archiveOnly: report.archiveOnly
		, sourceProjectsMatched: report.checked.sourceProjectsMatched ?? null
		, observations: details.size, packageSets: used.size, files: []
	};
	for(const [id, data] of files)
	{
		const path = id + ".json";
		const body = canonicalJson({ schemaVersion: 1, scope, ...data });
		await writeFile(join(out, path), body, { flag: "wx" });
		index.files.push({ path, sha256: sha256(body) });
	}
	await writeFile(join(out, "index.json"), canonicalJson(index), { flag: "wx" });
}
