/**
 * Select the CLI package configuration a recorded report was built from, using only
 * the current configuration and its exact recorded source predecessors.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sha256 } from "./source-history-digest.mjs";
import { beforeInstalledReleaseSource } from "./installed-release-source-history.mjs";
import { beforeCliImportRepairSource, cliImportRepairHistoryPath, reverseCliImportRepairUpdate } from "./cli-import-repair-history.mjs";
import { beforeFinRefinementSource } from "./fin-refinement-source-history.mjs";
import { beforeFinDistributionSource, finDistributionHistoryPath } from "./fin-distribution-source-history.mjs";
import { beforeNpmFinDiagnosticsSource, npmFinDiagnosticsHistoryPath } from "./npm-fin-diagnostics-source-history.mjs";
import { beforeNestedFinSource, nestedFinHistoryPath } from "./nested-fin-source-history.mjs";

export const cliPackageConfigPath = "config/cli-package.v1.json";
// The ordinary CLI bundle adds only its generated README and manifest.
export const cliPackageExtras = Object.freeze(["README.md", "package.json"]);
// Newest first. Each step reverses only a transition whose current digest was recorded.
const lineage = [
	[beforeCliImportRepairSource, cliImportRepairHistoryPath]
	, [beforeFinDistributionSource, finDistributionHistoryPath]
	, [beforeNpmFinDiagnosticsSource, npmFinDiagnosticsHistoryPath]
	, [beforeNestedFinSource, nestedFinHistoryPath]
];

/**
 * Current configuration plus every distinct exact predecessor in the recorded lineage.
 *
 * @param readSource - Current or authenticated historical source reader.
 */
export const authenticatedCliPackageConfigs = async (readSource = readFile) => {
	let text = (await readSource(cliPackageConfigPath)).toString();
	const candidates = new Map([[sha256(text), text]]);
	// A shallow consumer checkout has neither release commit. Walk only
	// consecutive, authenticated transitions from the supplied source.
	const releaseHistory = await readFile("docs/evidence/vo1224-cli-configuration-source-history-20261215.json", "utf8");
	assert.equal(sha256(releaseHistory), "e939d3e01094d2f95fe4f84068616f3c3b0d7f5bf9325677d6a99ca76e55fdc1");
	const { repairUpdate, candidateUpdate } = JSON.parse(releaseHistory);
	text = beforeInstalledReleaseSource(cliPackageConfigPath, text, repairUpdate.currentSha256);
	candidates.set(sha256(text), text);
	assert.equal(repairUpdate.previousSha256, candidateUpdate.currentSha256);
	for(const update of [repairUpdate, candidateUpdate])
	{
		assert.equal(update.path, cliPackageConfigPath);
		if(sha256(text) !== update.currentSha256) continue;
		text = reverseCliImportRepairUpdate(text, update);
		candidates.set(update.previousSha256, text);
	}
	for(const [step, historyPath] of lineage)
	{
		const history = JSON.parse(await readFile(historyPath, "utf8"));
		const update = history.updates.find(
			item => item.path === cliPackageConfigPath
		);
		assert.ok(update, `${historyPath}: ${cliPackageConfigPath}`);
		const current = beforeFinRefinementSource(
			cliPackageConfigPath, text, update.currentSha256
		);
		if(sha256(current) !== update.currentSha256) continue;
		candidates.set(update.currentSha256, current);
		const previous = step(cliPackageConfigPath, current);
		assert.equal(sha256(previous), update.previousSha256, historyPath);
		candidates.set(update.previousSha256, previous);
	}
	const oldest = beforeFinRefinementSource(cliPackageConfigPath, text);
	candidates.set(sha256(oldest), oldest.toString());
	return [...candidates].map(([digest, source]) => ({ sha256: digest, config: JSON.parse(source) }));
};

/**
 * Choose the single authenticated configuration matching a recorded CLI inventory.
 * The report only selects among recorded configurations; it never introduces one.
 *
 * @param cli - Recorded CLI inventory.
 * @param readSource - Current or authenticated historical source reader.
 * @param root0 - Trusted bundle profile fixed by the calling validator.
 * @param root0.extras - Exact generated or bundled paths beyond the configured sources.
 */
export const selectCliPackageConfig = async (cli, readSource = readFile, { extras = cliPackageExtras } = {}) => {
	const recorded = [...(cli?.files ?? []).map(file => file.path)].sort();
	const candidates = await authenticatedCliPackageConfigs(readSource);
	const matching = candidates.filter(({ config }) =>
		cli?.package?.name === config.name && cli?.package?.version === config.version
		&& cli?.sourceDateEpoch === config.sourceDateEpoch
		&& JSON.stringify(recorded) === JSON.stringify([...config.files, ...extras].sort()));
	// With no match, report the recorded list against the current closure as before.
	if(matching.length === 0) assert.deepEqual(recorded, [...candidates[0].config.files, ...extras].sort(), "recorded CLI inventory must match exactly one authenticated configuration");
	assert.equal(matching.length, 1, "recorded CLI inventory must match exactly one authenticated configuration");
	return matching[0].config;
};

/**
 * Rewrite a recorded CLI inventory to another authenticated configuration's closure.
 * Recorded entries stay as recorded, files only the target ships are added at
 * current bytes, and the rest are dropped, so selection moves only between recorded configurations.
 *
 * @param cli - Recorded CLI inventory.
 * @param config - Authenticated configuration whose closure the result must select.
 * @param readSource - Reader for target files the recorded inventory lacks.
 * @param root0 - Trusted bundle profile fixed by the calling validator.
 * @param root0.extras - Exact generated or bundled paths beyond the configured sources.
 */
export const retargetCliInventory = async (cli, config, readSource = readFile, { extras = cliPackageExtras } = {}) => {
	const wanted = new Set([...config.files, ...extras]);
	const files = cli.files.filter(file => wanted.has(file.path));
	for(const path of config.files.filter(path => !files.some(file => file.path === path)))
	{
		const bytes = await readSource(path);
		files.push({ path, bytes: bytes.length, sha256: sha256(bytes), mode: 0o644 });
	}
	return { ...cli, files: files.sort((left, right) => left.path.localeCompare(right.path)) };
};
