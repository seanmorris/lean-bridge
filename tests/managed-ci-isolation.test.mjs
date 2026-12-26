/**
 * Keep each managed host's acceptance and final gate in an independent job.
 *
 * @file
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { assertManagedCiIsolation, managedCiRecordScript } from "./helpers/managed-ci-isolation.mjs";
import { disableNominalSubtypeJvmWorkflow, nominalSubtypeJvmCiBlock } from "./helpers/nominal-subtype-jvm-ci-workflow.mjs";
import "./helpers/managed-nominal-gate-history-tests.mjs";

const workflow = () => readFile(".github/workflows/consumer-matrix.yml", "utf8");
const directProof = { id: "direct_proof_managed", continueOnError: true };
const optionalManaged = {
	id: "optional_parameters_managed", continueOnError: true
};
const hostNullManaged = { id: "host_null_managed", continueOnError: true };
const optionalLanguage = {
	id: "optional_parameters_language", continueOnError: true
};
const checkDirectProof = source => assertManagedCiIsolation(source, null, {
	dotnet: [directProof, optionalManaged, hostNullManaged]
	, jvm: [directProof, optionalManaged, hostNullManaged]
	, ruby: [{ id: "direct_proof_language", continueOnError: true }
		, optionalLanguage]
});
const additional = {
	dotnet: [directProof, optionalManaged, hostNullManaged]
	, jvm: ["nominal_jvm", directProof, optionalManaged, hostNullManaged]
	, ruby: [{ id: "direct_proof_language", continueOnError: true }
		, optionalLanguage]
};
const checkCurrent = source => assertManagedCiIsolation(source, null, additional);

test("managed recording emits exactly the selected row and fails closed on every incomplete outcome", async () => {
	const source = await workflow();
	const flags = ["--noprofile", "--norc", "-euo", "pipefail", "-c"];
	const env = { PATH: "/usr/bin:/bin", JAVA_HOME: "/fixture/jdk" };
	const run = (script, node) => spawnSync("/bin/bash"
		, [...flags, "node() { " + node + "; };\n" + script]
		, { encoding: "utf8", env });
	for(const [profile, extra] of Object.entries(additional))
	{
		const ids = ["consumer", "ordinary_" + profile, "type_corpus_" + profile, ...extra.map(step => step.id ?? step)];
		const cases = [{}, ...["failure", "skipped", "cancelled"].flatMap(outcome => ids.map(id => ({ [id]: outcome })))];
		let command;
		for(const outcomes of cases)
		{
			const script = managedCiRecordScript(source, profile, additional, outcomes);
			const result = run(script, 'printf "%s\\0" "$@"');
			assert.equal(result.status, 0, result.stderr); assert.equal(result.stderr, "");
			const args = result.stdout.split("\0"), success = !Object.keys(outcomes).length;
			command ??= args.at(-2);
			assert.ok(command.startsWith("npm run test:consumer:managed && "));
			assert.ok(command.includes("tests/native-" + profile + ".test.mjs"));
			assert.deepEqual(args, [
				"scripts/consumer-ci.mjs", "record", "--consumer", profile
				, "--output", "build/consumer-ci/results/" + profile + ".json"
				, "--performance", "build/consumer-ci/performance/" + profile + ".json"
				, "--test-result", success ? "passed" : "failed"
				, "--package-installation", String(success)
				, "--real-lean-execution", String(success), "--command", command, ""
			]);
		}
		assert.equal(run(managedCiRecordScript(source, profile, additional), "return 17").status, 17);
	}
});

test("managed JVM bootstrap uses the shared pinned Kotlin downloader", async () => {
	const source = await workflow();
	const step = source.split("      - name: Compile ordinary Lean APIs and install Maven packages in Java and Kotlin\n")[1]?.split("      - name: ")[0];
	assert.ok(step);
	const dependencies = source.split("      - name: Install dependencies for ordinary_jvm\n")[1]?.split("      - name: ")[0];
	assert.ok(dependencies);
	assert.ok(dependencies.includes("bash scripts/install-ci-apt.sh maven unzip\n"));
	assert.ok(dependencies.includes("if: matrix.profile == 'jvm'\n"));
	assert.ok(step.includes(
		"bash scripts/download-pinned-release-asset.sh kotlin-compiler \"build/kotlin-compiler.zip\""
	));
	const downloader = await readFile("scripts/download-pinned-release-asset.sh", "utf8");
	assert.ok(downloader.includes(
		"https://github.com/JetBrains/kotlin/releases/download/v2.2.0/kotlin-compiler-2.2.0.zip"
	));
	assert.ok(downloader.includes(
		"https://api.github.com/repos/JetBrains/kotlin/releases/assets/266479493"
	));
	assert.ok(downloader.includes(
		"1adb6f1a5845ba0aa5a59e412e44c8e405236b957de1a9683619f1dca3b16932"
	));
});

test("managed CI isolates timeout budgets, profile gates and artifact names", async () => {
	assert.deepEqual(checkCurrent(await workflow()), {
		profiles: ["dotnet", "jvm", "ruby"], timeoutMinutesPerProfile: 360
		, failFast: false, selectedOutcomeCases: 54
		, artifactNamesIncludeProfile: true, commandsCompared: 0
	});
});

test("managed CI rejects dropped gates, shared artifacts and incomplete bootstrap", async () => {
	const source = await workflow();
	const match = /^ {2}managed-consumers:\n[\s\S]*?(?=^ {2}[a-z][a-z0-9-]*:\n)/mu.exec(source);
	assert.ok(match);
	const body = match[0];
	for(const [before, after] of [
		["profile: [dotnet, jvm, ruby]", "profile: [dotnet, jvm]"]
		, ["fail-fast: false", "fail-fast: true"]
		, ["timeout-minutes: 360", "timeout-minutes: 240"]
		, ["if: matrix.profile == 'jvm'", "if: matrix.profile == 'dotnet'"]
		, ["if: always() && matrix.profile == 'ruby'", "if: always()"]
		, ["Record Ruby consumer observations\n        if: always() && matrix.profile == 'ruby'", "Record Ruby consumer observations\n        if: always()"]
		, ["Record Ruby consumer observations", "Missing Ruby recorder"]
		, ["for consumer in ${{ matrix.profile }}; do", "for consumer in dotnet jvm ruby; do"]
		, ["name: consumer-results-managed-${{ matrix.profile }}-${{ github.sha }}", "name: consumer-results-managed-${{ github.sha }}"]
		, ["path: build/consumer-ci/results/${{ matrix.profile }}.json", "path: build/consumer-ci/results/*.json"]
		, ["      - name: Prepare the pinned native compiler\n", "      - name: Prepare the pinned native compiler\n        if: matrix.profile == 'dotnet'\n"]
		, ["      - name: Install apt dependencies for Prepare the pinned native compiler\n", "      - name: Install apt dependencies for Prepare the pinned native compiler\n        if: matrix.profile == 'dotnet'\n"]
		, ["          sudo apt-get update && sudo apt-get install -y build-essential zstd m4\n", ""]
		, ["steps.type_corpus_jvm.outcome != 'success'", "steps.type_corpus_jvm.outcome == 'failure'"]
		, ["steps.nominal_jvm.outcome != 'success'", "steps.nominal_jvm.outcome == 'failure'"]
		, [" || steps.nominal_jvm.outcome != 'success'", ""]
		, ["id: nominal_jvm\n", "id: nominal_jvm\n        continue-on-error: true\n"]
		, [nominalSubtypeJvmCiBlock, nominalSubtypeJvmCiBlock.replace("matrix.profile == 'jvm'", "matrix.profile == 'dotnet'")]
		, [nominalSubtypeJvmCiBlock, ""]
	]) {
		const changed = body.replace(before, after);
		assert.notEqual(changed, body, before);
		assert.throws(() => checkCurrent(source.replace(body, changed)), undefined, before);
	}
});

test("managed CI retains the historical baseline without accepting a removed current gate", async () => {
	const previous = disableNominalSubtypeJvmWorkflow(await workflow());
	assert.equal(checkDirectProof(previous).selectedOutcomeCases, 51);
	assert.throws(() => checkCurrent(previous));
});

test("managed CI rejects undeclared, missing, duplicated and misrouted additional acceptance IDs", async () => {
	const source = await workflow();
	assert.throws(() => assertManagedCiIsolation(source));
	for(const additional of [{ unknown: ["nominal_jvm"] }, { jvm: [] }
		, { jvm: ["missing"] }, { jvm: ["consumer"] }
		, { jvm: ["nominal_jvm", "nominal_jvm"] }
		, { dotnet: ["nominal_jvm"] }, { jvm: ["invalid-id"] }])
		assert.throws(() => assertManagedCiIsolation(source, null, additional));
	assert.throws(() => checkCurrent(source.replace(nominalSubtypeJvmCiBlock, nominalSubtypeJvmCiBlock.repeat(2))));
});
