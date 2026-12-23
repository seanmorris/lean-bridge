/** @file Keep synthetic JVM callers separate from installed package evidence. */
import assert from "node:assert/strict";
import { generateCopiedJvmKotlinPackage } from "../../src/backends/jvm/copied-kotlin.mjs";
import { parameterNamesKey } from "../../src/binding-ir/public-parameters.mjs";

/**
 * Compile callers with the same public parameter metadata the current compiler
 * supplies for a reviewed package. Leave the independent review unchanged.
 *
 * @param review - Reviewed copied-value contract, without producer metadata.
 */
export function checkedJvmFixtureFiles(review)
{
	const ir = structuredClone(review);
	for(const declaration of ir.declarations)
		declaration.source.extensions[parameterNamesKey] = declaration.parameters.map(site => site.name);
	return generateCopiedJvmKotlinPackage(ir);
}

/**
 * Independent test doubles use plain argument exceptions and have no checked
 * ABI. Only adapt their one domain assertion, never a host shape assertion.
 *
 * @param caller - Current Java or Kotlin consumer.
 * @param full - Whether this API accepts proof-backed inputs.
 */
export function legacyJvmModelCaller(caller, full)
{
	const pattern = /org\.leanbridge\.\w+\.Api\.ValidationException\b/gu;
	assert.equal([...caller.matchAll(pattern)].length, Number(full));
	return caller.replace(pattern, "IllegalArgumentException");
}
