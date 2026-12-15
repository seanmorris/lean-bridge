/** @file Join live consumer results with workflow status and independently replayed historical coverage. */
import {expectedConsumerIds} from "../../src/adoption/consumer-support.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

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

const retainedCoverage = (text, revision) => {
	const data = parseObject(text);
	if(!/^[a-f0-9]{40}$/u.test(revision) || data?.revision !== revision || data.product !== workshopPackageProduct
		|| data.needsRepairedEvidence !== 0 || Object.keys(data.profiles ?? {}).length !== profiles.length) return null;

	let installed = 0, compilerOnly = 0;
	const counts = {};
	for(const id of profiles)
	{
		const row = data.profiles[id];
		if(!Number.isSafeInteger(row?.installed) || row.installed <= 0
			|| !Number.isSafeInteger(row.compilerOnly) || row.compilerOnly <= 0) return null;
		counts[id] = {installed: row.installed, compilerOnly: row.compilerOnly};
		installed += row.installed;
		compilerOnly += row.compilerOnly;
	}
	if(installed !== data.installable || installed !== data.verifiedOnRepair
		|| compilerOnly !== data.earlierCompilerOnly || compilerOnly !== data.compilerControlsVerifiedOnRepair) return null;
	return {product: data.product, installed, compilerOnly, profiles: counts};
};

/**
 * Keep only job conclusions and validated evidence, never arbitrary Actions outputs.
 *
 * @param report - Validated live rows or a failed observation diagnostic.
 * @param workflow - Consumer workflow source from the checked-out revision.
 * @param context - Serialized GitHub Actions needs context.
 * @param revision - Commit being tested, not the historical package revision.
 */
export function aggregateConsumerMatrix(report, workflow, context, revision)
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
	const complete = expected.includes("documentation") && Object.keys(needs).length === expected.length
		&& Object.values(jobs).every(status => status === "success");
	const retained = retainedCoverage(needs.documentation?.outputs?.installed, revision);
	const passed = report.result === "passed" && complete && retained !== null;
	return {...report, result: passed ? "passed" : "failed", revision, jobs, complete, retained};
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
		, "", "## Retained package evidence (not live executions)", ""
		, coverage ? `Product ${coverage.product}: ${coverage.installed} installed positions across ${Object.keys(coverage.profiles).length} profiles; ${coverage.compilerOnly} separate compiler-only controls.`
			: "Missing or invalid coverage for this checkout."
		, ""
	].join("\n");
}
