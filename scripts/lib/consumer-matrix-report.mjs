/** @file Join live consumer results with workflow status and independently replayed historical coverage. */
import {evaluateConsumerResults, expectedConsumerIds} from "../../src/adoption/consumer-support.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {join} from "node:path";

const shards = {
	"node-javascript": "node", "node-typescript": "node"
	, "browser-javascript": "browser"
	, "php-native": "php-native", "php-wasm": "php-wasm"
	, dotnet: "managed-dotnet", jvm: "managed-jvm", ruby: "managed-ruby"
	, perl: "perl", python: "native-python", rust: "native-rust"
	, c: "native-c-family", cpp: "native-c-family", "wit-wasi": "wasi"
};

/**
 * Bind each validated row to the exact artifact and checkout. The contract
 * checks all submitted rows and rejects duplicates before reporting a gap.
 *
 * @param contract - Versioned downstream support requirements.
 * @param results - Observations in the same order as their source files.
 * @param paths - Absolute paths under the non-merged artifact download.
 * @param root - Results directory.
 * @param revision - Commit under test.
 */
export function workflowObservations(contract, results, paths, root, revision)
{
	let report;
	try
	{
		report = evaluateConsumerResults({contract, results});
	}
	catch(error)
	{
		if(error.code !== "missing-consumer-results") throw error;
		const present = new Set(results.map(row => row.consumer));
		report = {
			schemaVersion: 2
			, contractVersion: contract.contractVersion
			, result: "failed"
			, consumers: results
			, validationError: error.code
			, missingConsumers: contract.consumers.map(row => row.id).filter(id => !present.has(id))
		};
	}
	const artifacts = {};
	for(const [index, {consumer}] of results.entries())
	{
		const artifact = `consumer-results-${shards[consumer]}-${revision}`;
		if(!Object.hasOwn(shards, consumer) || paths[index] !== join(root, artifact, consumer + ".json"))
			throw Object.assign(new Error("Unexpected observation artifact: " + consumer), {code: "wrong-consumer-artifact"});
		artifacts[consumer] = artifact;
	}
	return {...report, artifacts};
}

const profiles = expectedConsumerIds.flatMap(id => {
	if(id === "jvm") return ["java", "kotlin"];
	if(id === "browser-javascript") return [id, "browser-react", "browser-worker"];
	return [id];
});

const parseObject = text => {
	try
	{
		const value = JSON.parse(text);
		return value && typeof value === "object" && !Array.isArray(value) ? value : null;
	}
	catch
	{
		return null;
	}
};

// The summary checkout has no npm dependencies. Count requirements from the
// live contract independently of the receipt parser in the documentation job.
const requiredCounts = (inventory, profile) => {
	const excluded = new Set(inventory.baseline.exclusions.filter(row => row.profile === profile).map(row => row.shape));
	const counts = {installed: 0, compilerOnly: 0};
	for(const {id, family} of inventory.shapes)
	{
		if(excluded.has(id)) continue;
		for(const position of inventory.families[family].positions)
		{
			const kind = family === "proof" && position === "result" ? "compilerOnly" : "installed";
			counts[kind] += inventory.paths.length;
		}
	}
	return counts;
};

// A total alone can hide a gap on one host and double counting on another.
const processCoverage = (audit, counts) => {
	const overlaps = audit?.overlaps;
	if(!overlaps || typeof overlaps !== "object" || Array.isArray(overlaps) || Object.keys(overlaps).length
		|| audit.unclassified !== 0 || Object.keys(audit.profiles ?? {}).length !== profiles.length) return null;
	let indexed = 0, original = 0;
	for(const id of profiles)
	{
		const row = audit.profiles[id];
		if(row?.unclassified !== 0 || !Number.isSafeInteger(row.indexed) || row.indexed < 0
			|| !Number.isSafeInteger(row.original) || row.original < 0 || row.notIndexed !== row.original
			|| row.indexed + row.original !== counts[id].installed) return null;
		indexed += row.indexed;
		original += row.original;
	}
	if(indexed !== audit.indexed || original !== audit.original || original !== audit.notIndexed) return null;
	return {indexed, original};
};

const retainedCoverage = (text, revision, inventory) => {
	const data = parseObject(text);
	if(!/^[a-f0-9]{40}$/u.test(revision) || data?.revision !== revision || data.product !== workshopPackageProduct
		|| data.needsRepairedEvidence !== 0 || Object.keys(data.profiles ?? {}).length !== profiles.length) return null;
	const declared = new Set(inventory.profiles.map(row => row.id));
	if(inventory.profiles.length !== profiles.length || !profiles.every(id => declared.has(id))) return null;

	let installed = 0, compilerOnly = 0;
	const counts = {};
	for(const id of profiles)
	{
		const row = data.profiles[id], required = requiredCounts(inventory, id);
		if(row?.installed !== required.installed || row.compilerOnly !== required.compilerOnly) return null;
		counts[id] = {installed: row.installed, compilerOnly: row.compilerOnly};
		installed += row.installed;
		compilerOnly += row.compilerOnly;
	}
	if(installed !== data.installable || installed !== data.verifiedOnRepair
		|| compilerOnly !== data.earlierCompilerOnly || compilerOnly !== data.compilerControlsVerifiedOnRepair) return null;
	const processes = processCoverage(data.processAuditIndex, counts);
	return processes ? {product: data.product, installed, compilerOnly, profiles: counts, processes} : null;
};

/**
 * Keep only job conclusions and validated evidence, never arbitrary Actions outputs.
 *
 * @param report - Validated live rows or a failed observation diagnostic.
 * @param workflow - Consumer workflow source from the checked-out revision.
 * @param context - Serialized GitHub Actions needs context.
 * @param revision - Commit being tested, not the historical package revision.
 * @param inventory - Type-surface contract at that commit.
 */
export function aggregateConsumerMatrix(report, workflow, context, revision, inventory)
{
	const needs = parseObject(context) ?? {};
	const source = workflow.split("\njobs:\n")[1] ?? "";
	const expected = [...source.matchAll(/^ {2}([\w-]+):$/gmu)].map(match => match[1]).filter(id => id !== "support-summary");
	const jobs = {};
	for(const id of expected)
	{
		const status = needs[id]?.result;
		jobs[id] = ["success", "failure", "skipped", "cancelled"].includes(status) ? status : "missing";
	}
	// A successful primary observation alone no longer closes these targets.
	// Preserve its installation and execution facts, but join the split gate
	// before rendering the test result. Never mutate the downloaded observation.
	const gates = {
		dotnet: "owned-dotnet-values"
		, "node-javascript": "npm-publication", "node-typescript": "npm-publication"
	};
	const consumers = (report.consumers ?? []).map(row =>
		Object.hasOwn(gates, row.consumer) && jobs[gates[row.consumer]] !== "success"
			? {...row, testResult: "failed"} : row);
	const complete = expected.includes("documentation") && Object.keys(needs).length === expected.length
		&& Object.values(gates).every(id => jobs[id] === "success")
		&& Object.values(jobs).every(status => status === "success");
	const retained = retainedCoverage(needs.documentation?.outputs?.installed, revision, inventory);
	const passed = report.result === "passed" && complete && retained !== null;
	return {...report, consumers, result: passed ? "passed" : "failed", revision, jobs, complete, retained};
}

/**
 * Present historical receipts separately from this run's observations.
 *
 * @param report - Aggregate support report.
 */
export function matrixMarkdown(report)
{
	const failed = Object.entries(report.jobs).filter(([, status]) => status !== "success");
	const coverage = report.retained;
	return [
		"", "## Live workflow jobs", ""
		, report.complete ? "All upstream jobs passed." : "Upstream job coverage is incomplete or unsuccessful."
		, ...failed.map(([id, status]) => "- " + id + ": " + status)
		, ...(report.validationError ? ["", "Consumer observations: " + report.validationError] : [])
		, ...(report.missingConsumers ? ["Missing consumers: " + report.missingConsumers.join(", ")] : [])
		, "", "## Retained package evidence (not live executions)", ""
		, coverage ? `Product ${coverage.product}: ${coverage.installed} installed positions across ${Object.keys(coverage.profiles).length} profiles; ${coverage.compilerOnly} separate compiler-only controls.`
			: "Missing or invalid coverage for this checkout."
		, ...(coverage ? [`Process evidence: ${coverage.processes.indexed} audited positions and ${coverage.processes.original} checked by the original installers.`] : [])
		, ""
	].join("\n");
}
