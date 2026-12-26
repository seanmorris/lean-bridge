/**
 * Independent reviewed scalar Fin input using the existing host argument labels.
 *
 * @file
 */
import { nativeFinReviewedIr } from "./reviewed-fin-fixture.mjs";
import { parameterNamesKey } from "../../src/binding-ir/public-parameters.mjs";
import assert from "node:assert/strict";

/**
 * Keep the original reviewed C fixture intact while naming host arguments.
 *
 * @param componentName - Package identity; WIT uses an unhyphenated C prefix.
 */
export const reviewedScalarHostIr = (componentName = "native-fin") => {
	const ir = nativeFinReviewedIr();
	ir.component = { ...ir.component, id: `${componentName}@1.0.0`, name: componentName };
	for(const declaration of ir.declarations)
		declaration.parameters.forEach((parameter, index) => { parameter.name = `arg${index}`; });
	return ir;
};

/**
 * Exercise both public naming conventions without installing five toolchains.
 *
 * @param reviewed - Use the reviewed labels instead of NativeFin.lean's binders.
 */
export function scalarFinEditorIr(reviewed)
{
	const ir = reviewedScalarHostIr();
	for(const d of ir.declarations)
		d.source.extensions[parameterNamesKey] = reviewed ? d.parameters.map(p => p.name)
			: d.name === "label" ? ["base", "offset", "name"] : ["value"];
	return ir;
}

/**
 * Check both bounds in the method's own JavaDoc or PHPDoc block.
 *
 * @param docs - Generated source.
 * @param signature - Exact method signature.
 * @param value - Public parameter name.
 */
export function checkMirrorComment(docs, signature, value)
{
	const method = docs.indexOf(signature);
	assert.ok(method >= 0, signature);
	const comment = docs.slice(docs.lastIndexOf("/**", method), method).trimEnd();
	assert.ok(comment.startsWith("/**") && comment.indexOf("*/") === comment.length - 2, signature);
	assert.ok(comment.includes("* " + value + " is below 10."), comment);
	assert.ok(comment.includes("* The result is below 10."), comment);
}
