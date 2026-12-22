/** @file Compare installed client reports with verified package-set archives. */
import assert from "node:assert/strict";
import { join } from "node:path";
import { verifyComponentPackageReceipt } from "../../../src/release/component-package-receipt.mjs";
import {
	packageSetReceiptName, readVerifiedPackageSetReceipt
} from "../../../src/release/package-set-receipt.mjs";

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
 */
export async function checkClientSets(inventory, locate)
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
				matches.push({
					label, target, receiptSha256: result.receiptSha256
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
