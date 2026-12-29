/**
 * Require the exact callback-result suite, installed reports and summary gate.
 *
 * @file
 */
import assert from "node:assert/strict";
import { consumerToolExportLines } from "./consumer-tool-lookups.mjs";

export const ownedRubyCallbackResultTestNames = [
	"owned-ruby-callback-results", "owned-ruby-callback-result-runtime"
	, "owned-ruby-callback-result-packaging"
	, "owned-ruby-callback-result-combined-packaging"
];
export const ownedRubyCallbackResultScript = "LEAN_BRIDGE_OWNED_RUBY_CALLBACK_RESULT_TEST=1 node --test --test-concurrency=1 "
	+ ownedRubyCallbackResultTestNames.map(name => `tests/${name}.test.mjs`).join(" ");
export const ownedRubyCallbackResultReports = [
	...["ordinary", "reviewed"].flatMap(mode => [
		`runtime-${mode}-no-host.json`, `runtime-${mode}-host.json`
		, `runtime-${mode}-combined.json`, `${mode}-no-host-package.json`
		, `${mode}-combined-package.json`, `${mode}-combined-release.json`
	])
].map(path => "build/owned-ruby-callback-results/" + path);

/**
 * Reject omitted cases, skipped execution, missing artifacts and optional jobs.
 *
 * @param workflow - Complete consumer workflow source.
 * @param manifest - Repository package scripts.
 */
export const assertOwnedRubyCallbackResultCi = (workflow, manifest) => {
	assert.equal(manifest.scripts["test:owned-ruby-callback-results"], ownedRubyCallbackResultScript);
	const job = workflow.split("  owned-ruby-callback-results:\n")[1]?.split(/\n {2}[a-z][a-z0-9-]*:\n/u)[0];
	assert.ok(job); assert.doesNotMatch(job, /^ {4}(?:if|continue-on-error):/mu);
	assert.match(job, /^ {4}runs-on: ubuntu-24\.04$/mu);
	assert.match(job, /^ {4}timeout-minutes: 180$/mu);
	assert.match(job, /sudo apt-get install -y [^\n]*\bm4\b[^\n]*\bripgrep\b/u);
	assert.match(job, /bash scripts\/bootstrap-toolchains\.sh/u);
	assert.match(job, /bash scripts\/bootstrap-rust-ci\.sh/u);
	assert.ok(job.includes("uses: ./.github/actions/callback-runtime"));
	assert.match(job, /bash scripts\/install-playwright-browsers\.sh chromium firefox webkit/u);
	for(const [id, version] of [["callback_python311", "3.11"], ["callback_python312", "3.12"]])
		assert.ok(job.includes(`        id: ${id}\n        uses: actions/setup-python@v7\n        with:\n          python-version: "${version === "3.11" ? "3.11.18" : "3.12.16"}"\n`));
	for(const dependency of ["mypy==2.3.1", "typing_extensions==4.6.0", "typing_extensions==4.16.0"])
		assert.ok(job.includes(dependency));
	assert.match(job, /uses: ruby\/setup-ruby@v1\n {8}with:\n {10}ruby-version: '3\.3\.12'/u);
	const step = job.split("      - name: Verify Ruby callback-result lifetimes\n")[1]?.split("      - name: ")[0];
	assert.ok(step); assert.doesNotMatch(step, /^ {8}(?:if|continue-on-error):/mu);
	assert.ok(step.includes('          LEAN_BRIDGE_COLLECTION_PYTHONS: \'["${{ steps.callback_python311.outputs.python-path }}", "${{ steps.callback_python312.outputs.python-path }}"]\'\n'));
	assert.match(step, /^ {8}shell: bash$/mu);
	const lines = step.split("        run: |\n")[1]?.trim().replace(/^ {10}/gmu, "");
	assert.equal(lines, ["set -euo pipefail", "source scripts/env.sh"
		, ...consumerToolExportLines("RUBY")
		, ...consumerToolExportLines("GEM")
		, "npm run test:owned-ruby-callback-results 2>&1 | tee build/owned-ruby-callback-results.log"
		, ...["tests 12", "pass 12", "fail 0", "cancelled 0", "skipped 0"].map(value => `rg '^# ${value}$' build/owned-ruby-callback-results.log`)
		, ...ownedRubyCallbackResultReports.map(path => "test -s " + path)].join("\n"));
	const upload = job.split("      - name: Preserve Ruby callback-result acceptance\n")[1];
	assert.match(upload, /^ {8}if: always\(\)$/mu);
	assert.match(upload, /^ {10}if-no-files-found: error$/mu);
	for(const path of ["build/owned-ruby-callback-results/", "build/owned-ruby-callback-results.log", "build/owned-ruby-callback-result-runtime.log"])
		assert.ok(upload.includes("            " + path + "\n"), path);
	const summary = workflow.split("  support-summary:\n")[1];
	assert.match(summary, /^ {6}- owned-ruby-callback-results$/mu);
	assert.ok(summary.includes("        if: needs.owned-ruby-callback-results.result != 'success'\n        run: exit 1\n"));
	return { tests: 12, testFiles: 4, reports: 12, failurePropagated: true };
};
