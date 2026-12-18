/**
 * The CLI configuration lineage contains only exact, deduplicated recorded predecessors.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sha256 } from "../../src/capsule/node.mjs";
import { authenticatedCliPackageConfigs, cliPackageConfigPath, retargetCliInventory, selectCliPackageConfig } from "./cli-package-config-history.mjs";
import { beforeNpmFinDiagnosticsSource, npmFinDiagnosticsHistoryPath } from "./npm-fin-diagnostics-source-history.mjs";
import { beforeFinDistributionSource, finDistributionHistoryPath } from "./fin-distribution-source-history.mjs";
import { beforeCliImportRepairSource, cliImportRepairHistoryPath } from "./cli-import-repair-history.mjs";
import { sourceAtFinHistoryMilestone } from "./source-at-fin-history-milestone.mjs";

const inventory = config => {
	const files = [...config.files, "README.md", "package.json"].map(path => ({ path }));
	return { package: { name: config.name, version: config.version }, sourceDateEpoch: config.sourceDateEpoch, files };
};

test("CLI package configurations come only from the current source and its recorded predecessors", async () => {
	const current = await readFile(cliPackageConfigPath, "utf8");
	const candidates = await authenticatedCliPackageConfigs();
	assert.equal(candidates[0].sha256, sha256(current));
	assert.equal(new Set(candidates.map(item => item.sha256)).size, candidates.length);
	const sourceAt = async (historyPath, reader) => {
		const history = JSON.parse(await readFile(historyPath, "utf8"));
		const update = history.updates.find(
			item => item.path === cliPackageConfigPath
		);
		return sourceAtFinHistoryMilestone(
			cliPackageConfigPath, update.currentSha256, reader
		);
	};
	const cliImport = await sourceAt(
		cliImportRepairHistoryPath, beforeCliImportRepairSource
	);
	const previous = candidates.find(item => item.sha256 === sha256(
		beforeCliImportRepairSource(cliPackageConfigPath, cliImport)
	));
	assert.ok(previous);
	assert.ok(!previous.config.files.includes("src/build/component-refinement-mirrors.mjs"));
	assert.ok(candidates[0].config.files.includes("src/build/component-refinement-mirrors.mjs"));
	// Registering the Fin documentation modules reconstructs its predecessor exactly.
	const finModule = "src/backends/native/fin-refinements.mjs";
	const distribution = await sourceAt(
		finDistributionHistoryPath, beforeFinDistributionSource
	);
	const beforeFin = candidates.find(item => item.sha256 === sha256(
		beforeFinDistributionSource(cliPackageConfigPath, distribution)
	));
	assert.ok(beforeFin);
	assert.ok(candidates[0].config.files.includes(finModule));
	assert.ok(!beforeFin.config.files.includes(finModule));
	// The #1419 module transition reconstructs its predecessor exactly.
	const diagnostics = await sourceAt(
		npmFinDiagnosticsHistoryPath, beforeNpmFinDiagnosticsSource
	);
	const beforeDiagnostics = candidates.find(item => item.sha256 === sha256(
		beforeNpmFinDiagnosticsSource(cliPackageConfigPath, diagnostics)
	));
	assert.ok(beforeDiagnostics);
	assert.ok(beforeFin.config.files.includes("src/build/component-engine-failure.mjs"));
	assert.ok(!beforeDiagnostics.config.files.includes("src/build/component-engine-failure.mjs"));
	for(const { config } of candidates) assert.deepEqual(await selectCliPackageConfig(inventory(config)), config);
	const base = candidates[0].config;
	for(const forged of [
		{ ...base, files: [...base.files, "src/build/unrecorded.mjs"] }
		, { ...base, files: base.files.filter(path => path !== "src/build/canonical-build.mjs") }
		, { ...base, version: "9.9.9" }
		, { ...base, sourceDateEpoch: base.sourceDateEpoch + 1 }
	]) await assert.rejects(() => selectCliPackageConfig(inventory(forged)), /exactly one authenticated configuration/u);
	await assert.rejects(() => selectCliPackageConfig(undefined), /exactly one authenticated configuration/u);
});

test("the repaired CLI can reach the original candidate, but a modified source cannot borrow its history", async () => {
	const candidates = await authenticatedCliPackageConfigs();
	const candidate = candidates.findIndex(item => item.sha256 === "b09add4dc15c917a44d1d9c7e72bcefcc3733db09d9500d29aaa6860986f32e7");
	assert.ok(candidate > 0);
	assert.equal(candidates[candidate - 1].sha256, "087cc0e240cc47ff61e0525a29f8e048dadc6c1d5e22c8ac5d267f6cf8e1e5d5");
	assert.equal(candidates[candidate + 1].sha256, "d5d0e8ed9d42902f440b4caa9e72a7a2f997939dc3100308a35cc746ed1517ff");
	const modified = (await readFile(cliPackageConfigPath, "utf8")) + " ";
	const unknown = await authenticatedCliPackageConfigs(() => modified);
	assert.deepEqual(unknown.map(item => item.sha256), [sha256(modified)]);
});

test("retargeted CLI inventories select every other recorded configuration", async () => {
	const candidates = await authenticatedCliPackageConfigs();
	const fixture = async path => Buffer.from(`fixture ${path}`);
	const paths = cli => cli.files.map(file => file.path).sort();
	for(const { config: built } of candidates)
	{
		const recorded = inventory(built);
		// Retargeting to the configuration that built a report changes nothing,
		// so a negative control must always choose a different one.
		assert.deepEqual(paths(await retargetCliInventory(recorded, built, fixture)), paths(recorded));
		const others = candidates.filter(({ config }) => JSON.stringify(config.files) !== JSON.stringify(built.files));
		assert.ok(others.length > 0);
		for(const { config } of others)
		{
			const changed = await retargetCliInventory(recorded, config, fixture);
			assert.notDeepEqual(paths(changed), paths(recorded));
			assert.deepEqual(await selectCliPackageConfig(changed), config);
			for(const file of changed.files.filter(file => recorded.files.some(item => item.path === file.path)))
				assert.deepEqual(file, recorded.files.find(item => item.path === file.path));
		}
	}
});
