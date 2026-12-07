/** @file Bind installed native/Perl observations to the exact candidate matrix. */
import assert from "node:assert/strict";
import { ownedCheckedRecordHostedRoutes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";

export const perlAbis = Object.freeze(["5.36.3", "5.38.2"].flatMap(version =>
	["threaded","unthreaded"].map(flavor => version+"-"+flavor)));
const perlCells = perlAbis.flatMap(abi => ["prebuilt-only", "build-xs"].map(mode => abi+"/bin/perl/"+mode)).toSorted();

/**
 * Drop only the runner checkout prefix; preserve the ABI, installation mode and check count.
 *
 * @param row - One replayed route.
 */
export function perlCandidateChecks(row)
{
	const cells = Object.entries(row.checks).map(([key,count]) => {
		const match = key.match(/(?:^|\/)\.toolchains\/perl\/([^/]+\/bin\/perl\/[^/]+)$/u);
		assert.ok(match, "Expected a pinned Perl interpreter and install mode");
		return [match[1],count];
	});
	assert.deepEqual(cells.map(([key]) => key).toSorted(), perlCells, row.route);
	return Object.fromEntries(cells);
}

/**
 * Check the observed native relocation and exact Perl ABI/mode rows after receipt and source replay.
 *
 * @param profile - Either native or perl.
 * @param report - Original lane report from the authenticated ZIP.
 * @param rows - Replayed handoff rows (including observed counts).
 */
export function checkNativePerlCandidateReport(profile, report, rows)
{
	assert.ok(["native", "perl"].includes(profile));
	assert.deepEqual(rows.map(row => row.route), ownedCheckedRecordHostedRoutes);
	assert.deepEqual(report.reports.map(row => row.route), ownedCheckedRecordHostedRoutes);
	for(const [index, row] of rows.entries())
	{
		const entry = report.reports[index], resultOnly = row.route.endsWith("-result-only");
		if(profile === "native")
		{
			for(const lang of ["c", "cpp"])
			{
				const prefix = "owned-checked-record-" + (resultOnly ? "result-only-" : "") + lang;
				const output = prefix + ":" + row.checks[lang] + "\n";
				assert.equal(entry.relocated[lang].stdout, output, row.route + "/" + lang);
				if(lang === "cpp" && !resultOnly)
				{
					assert.equal(entry.relocated.cpp.sanitizer.coldStdout, "cold\n");
					assert.equal(entry.relocated.cpp.sanitizer.stdout, output);
				}
			}
		}
		else perlCandidateChecks(row);
	}
}
