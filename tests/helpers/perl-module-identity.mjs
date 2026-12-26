/** @file Check the Perl package name without adding Perl fields to the shared native model. */
import assert from "node:assert/strict";
import { join } from "node:path";
import { readVerifiedCpanPackage } from "../../src/release/cpan-package.mjs";

/**
 * Check the exact CPAN distribution in an already validated package-set receipt.
 * Retained models also recorded the module, so check both identities for those.
 *
 * @param receipt - Verified package set.
 * @param model - Native model saved with the receipt.
 * @param expected - Module selected by the author.
 */
export function assertPerlReceiptModule(receipt, model, expected)
{
	const components = receipt.packages.filter(pkg => pkg.target === "cpan" && pkg.role === "component");
	assert.deepEqual(components.map(pkg => pkg.name), [expected.replaceAll("::", "-")]);
	if(Object.hasOwn(model, "moduleName")) assert.equal(model.moduleName, expected);
}

/**
 * Check a fresh package against the requested namespace and the exact shared model.
 *
 * @param outputRoot - Canonical build output.
 * @param model - Native model before projecting to CPAN.
 * @param expected - Module selected by the author.
 */
export async function assertBuiltPerlModule(outputRoot, model, expected)
{
	const { manifest, files } = await readVerifiedCpanPackage(join(outputRoot, "packages/component"));
	assert.equal(manifest.module, expected);
	assert.equal(manifest.distribution, expected.replaceAll("::", "-"));
	assert.equal(Object.hasOwn(model, "moduleName"), false);
	assert.deepEqual(JSON.parse(files.get("model.json")), model);
}
