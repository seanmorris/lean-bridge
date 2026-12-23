/** @file Compare installed client reports with verified package-set archives. */
import assert from "node:assert/strict";
import { join } from "node:path";
import { inspectLeanProject } from "../../../src/analyze/lean-project.mjs";
import { verifyComponentPackageReceipt } from "../../../src/release/component-package-receipt.mjs";
import {
	packageSetReceiptName, readVerifiedPackageSetReceipt
} from "../../../src/release/package-set-receipt.mjs";
import { families } from "./installed-inventory.mjs";

export const targets = {
	npm: "npm", jvm: "maven", rust: "cargo", c: "c", cpp: "cpp"
	, dotnet: "nuget", python: "pypi", ruby: "rubygems"
	, perl: "cpan", wit: "wit-wasi"
};
const sorted = items => items.toSorted((a, b) => a.path.localeCompare(b.path));
const verify = async (path, legacy) => {
	const checked = await readVerifiedPackageSetReceipt({ receiptPath: join(path, packageSetReceiptName) });
	if(legacy)
	{
		const receiptPath = join(path, "component-package-receipt.json");
		const old = await verifyComponentPackageReceipt({ receiptPath });
		return { ...checked, componentReceipt: old.receiptSha256 };
	}
	return checked;
};

/**
 * Read each handoff once, including the five npm clients using the same
 * archives. A failed handoff must be reported for every affected profile.
 *
 * @param inventory - Installed results grouped by generator and profile.
 * @param locate - Resolve a local handoff directory for a target, route, and example.
 * @param gate - Optional independent replay of the release and both builds.
 */
export async function checkClientSets(inventory, locate, gate)
{
	const seen = new Map(), matches = [], issues = [...inventory.issues];
	for(const { family, rows } of inventory.reports)
	{
		for(const { profile, route, name, identity } of rows)
		{
			const label = [profile, route, name].join("/");
			try
			{
				const target = family === "php" ? profile : targets[family];
				const path = locate(target, route, name);
				assert.ok(path, "Missing package handoff");
				const legacy = identity.receiptKind === "component";
				if(!seen.has(path)) seen.set(path, verify(path, legacy));
				const { receipt, result, componentReceipt } = await seen.get(path);
				const packages = receipt.packages.filter(p => p.target === target);
				const component = packages.find(p => p.role === "component");
				assert.ok(component, "No component for " + target);
				const compiled = receipt.profiles.find(p => p.id === component.profile);
				if(profile === "php-native") assert.deepEqual(identity.compiled, compiled, "Native PHP profile differs from the receipt");
				if(identity.receiptKind !== "archives-only")
				{
					assert.equal(identity.receipt, legacy ? componentReceipt : result.receiptSha256);
					assert.equal(identity.binding, compiled.bindingIrSha256, "Stale binding identity");
				}
				if(family === "npm")
				{
					const runtime = packages.find(p => p.role === "runtime");
					assert.deepEqual(component.artifacts.map(a => a.sha256), [identity.component]);
					assert.deepEqual(runtime.artifacts.map(a => a.sha256), [identity.runtime]);
				}
				else assert.deepEqual(sorted(packages.flatMap(p => p.artifacts)), sorted(identity.archives), "Stale archive identity");
				let candidate;
				if(gate)
				{
					const { revision, candidateId, reportSha256, receiptSha256, checkedSha256 } = await gate(target, route, name);
					assert.equal(receiptSha256, result.receiptSha256, "Different package set from the two builds");
					candidate = { revision, candidateId, reportSha256 };
					if(family === "npm")
					{
						assert.deepEqual(identity.gate, candidate, "Installed client names a different release candidate");
						assert.equal(identity.checkedSha256, checkedSha256, "Stale checked declarations");
					}
				}
				matches.push({
					label, target, receiptSha256: result.receiptSha256
					, ...candidate && { candidate }
					, bindingIrSha256: compiled.bindingIrSha256
					, runtimeIdentity: compiled.runtimeIdentity
					, sourceTree: receipt.source.treeSha256
					, receiptKind: identity.receiptKind
				});
			}
			catch(error)
			{ issues.push({ label, message: error.message }); }
		}
	}
	return { matches, issues, handoffs: seen.size };
}

/**
 * Compare the supplied Lean inputs with each matched receipt. Preserve
 * the archive matches so an input mismatch cannot hide a damaged archive.
 *
 * @param checked - Archive matches and issues from checkClientSets.
 * @param locate - Look up a project by target/route/example.
 */
export async function checkProjectSources(checked, locate)
{
	const projects = new Map(), matched = new Set();
	for(const { label, target, sourceTree } of checked.matches)
	{
		const [, route, name] = label.split("/");
		const key = [target, route, name].join("/");
		try
		{
			const root = locate(key);
			assert.ok(root, "Missing Lean project for " + key);
			if(!projects.has(root)) projects.set(root, inspectLeanProject(root));
			const { sourceTreeSha256, configurationRecord } = await projects.get(root);
			assert.equal(sourceTreeSha256, sourceTree, "Different packaged source for " + key);
			assert.ok(Object.hasOwn(configurationRecord.configuration.targets ?? {}, target), "Missing export target for " + key);
			matched.add(key);
		}
		catch(error)
		{ checked.issues.push({ label, message: error.message }); }
	}
	return matched.size;
}

/**
 * Check each non-npm job's summary against a fresh read of its observations
 * and package sets. Don't let a failed job disappear behind copied JSON rows.
 *
 * @param data - Installed inventory for the requested families.
 * @param checked - Matches and issues from the independent handoff check.
 * @param read - Read the target's checks.json.
 */
export function reconcileCollections(data, checked, read)
{
	for(const { family } of data.reports)
	{
		if(family === "npm") continue;
		for(const target of family === "php" ? families.php : [targets[family]])
		{
			const label = target + "/checks";
			try
			{
				const report = read(target);
				assert.equal(report.target, target, "Wrong collected target");
				assert.equal(report.family, family, "Wrong collected family");
				for(const issue of report.issues)
					if(!checked.issues.some(item => item.label === issue.label))
						checked.issues.push({ label: issue.label, message: "Collector: " + issue.message });
				const profiles = family === "php" ? [target] : families[family];
				const dedicated = data.dedicated.filter(item => profiles.includes(item.profile));
				assert.deepEqual(report.dedicated, dedicated, "Different profile coverage");
				const matches = checked.matches.filter(item => item.target === target);
				assert.deepEqual(report.matches, matches, "Different installed handoffs");
				assert.equal(report.handoffs, 8, "Expected eight handoffs");
				assert.equal(matches.length, profiles.length * 8, "Incomplete installed results");
			}
			catch(error)
			{ checked.issues.push({ label, message: error.message }); }
		}
	}
}
