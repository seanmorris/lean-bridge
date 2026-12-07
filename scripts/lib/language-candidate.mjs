/** @file Check source-free language installations against the verified release handoffs. */
import assert from "node:assert/strict";
import { ownedCheckedRecordHostedRoutes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";

const extensions = {python: ".whl", ruby: ".gem", rust: ".crate"};
const versions = {python: /^Python 3\.11\.\d+$/u, ruby: /^ruby 3\.3\.12\s/u, rust: /^rustc 1\.90\.0\s/u};

/**
 * Bind relocation counts and deterministic reassembly to the exact package verified by the shared replay.
 *
 * @param profile - Language job selected by the operator.
 * @param report - Report from the original verified ZIP.
 * @param rows - Lane-specific receipts and installed observations already replayed.
 */
export function checkLanguageCandidateReport(profile, report, rows)
{
	assert.ok(Object.hasOwn(extensions,profile));
	assert.deepEqual(rows.map(r => r.route), ownedCheckedRecordHostedRoutes);
	assert.deepEqual(report.reports.map(r => r.route), ownedCheckedRecordHostedRoutes);
	for(const [i,row] of rows.entries())
	{
		const r = report.reports[i], obs = r.observations[profile];
		assert.deepEqual(r.profiles,[profile]);
		assert.deepEqual(Object.keys(row.checks),[profile]);
		assert.match(r.versions[profile],versions[profile]);
		assert.equal(obs.relocatedChecks,row.checks[profile],row.route + ": relocated consumer result");
		if(profile === "python") assert.equal(obs.installation.resolvedOffline,true);
		const rebuilt = r.reassembled[profile];
		assert.ok(rebuilt.archive.endsWith(extensions[profile]));
		const archives = r.packageSetReceipt.packages.flatMap(pkg => pkg.artifacts);
		assert.deepEqual(archives.map(({path,sha256}) => ({path,sha256})),
			[{path: "archives/"+rebuilt.archive,sha256: rebuilt.sha256}],row.route + ": receipt vs reassembly");
	}
}
