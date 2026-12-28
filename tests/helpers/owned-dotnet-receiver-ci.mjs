/**
 * Require complete C# receiver acceptance and retain every installed report.
 *
 * @file
 */
import { assertRequiredConsumerJob } from "./required-consumer-job.mjs";
import assert from "node:assert/strict";
import { assertOwnedRubyReceiverCi } from "./owned-ruby-receiver-ci.mjs";
import { assertOwnedDotnetBorrowCi } from "./owned-dotnet-borrow-evidence.mjs";

export const ownedDotnetReceiverScript = "LEAN_BRIDGE_OWNED_DOTNET_RECEIVER_TEST=1 node --test --test-concurrency=1 tests/owned-dotnet-receivers.test.mjs tests/owned-dotnet-receiver-packaging.test.mjs tests/owned-dotnet-receiver-plain.test.mjs";
export const ownedDotnetReceiverReports = ["ordinary", "reviewed"].flatMap(mode =>
	["", "-package", "-plain", "-consuming"].map(suffix => `build/owned-dotnet-receivers/${mode}${suffix}.json`));

/**
 * Keep both source paths, all optional-capability cases and package verification.
 *
 * @param workflow - Complete downstream workflow source.
 * @param manifest - Actual package scripts.
 */
export const assertOwnedDotnetReceiverCi = (workflow, manifest) => {
	assertOwnedRubyReceiverCi(workflow, manifest); assertOwnedDotnetBorrowCi(workflow, manifest);
	assert.equal(manifest.scripts["test:owned-dotnet-receivers"], ownedDotnetReceiverScript);
	const job = workflow.split("\n  owned-dotnet-values:\n")[1].split(/^ {2}[\w-]+:\n/mu)[0];
	assert.match(job, /^ {4}needs: type-surface-authentication$/mu);
	assertRequiredConsumerJob(job, "owned-dotnet-values");
	const steps = job.split("      - name: ").filter(section => section.split("\n").includes("        id: owned_dotnet_values"));
	assert.equal(steps.length, 1); const [step] = steps;
	assert.doesNotMatch(step, /^ {8}(?:if|continue-on-error):/mu);
	for(const line of [
		"npm run test:owned-dotnet-receivers > build/owned-dotnet-receivers.log 2>&1"
		, "cat build/owned-dotnet-receivers.log"
		, ...["tests 10", "pass 10", "fail 0", "cancelled 0", "skipped 0"].map(value => `rg '^# ${value}$' build/owned-dotnet-receivers.log`)
		, ...ownedDotnetReceiverReports.map(path => "test -s " + path)
	]) assert.ok(step.split("\n").includes("          " + line), line);
	const upload = job.split("      - name: Upload owned NuGet package reports\n")[1]?.split("      - name: ")[0];
	assert.match(upload ?? "", /^ {10}if-no-files-found: error$/mu);
	for(const path of ["build/owned-dotnet-receivers/", "build/owned-dotnet-receivers.log"])
		assert.ok(upload.split("\n").includes("            " + path));
	assert.ok(workflow.includes('consumer_command="$consumer_command && npm run test:owned-dotnet-receivers"'));
};
