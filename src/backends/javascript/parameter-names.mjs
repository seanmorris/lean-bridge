/** @file Resolve host spellings without renaming ABI or lifetime slots. */
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";

// Strict-mode bindings plus globals, imports, and locals used inside generated calls.
const reserved = new Set((
	"arguments eval await break case catch class const continue debugger default delete do else enum "
	+ "export extends false finally for function if implements import in instanceof interface let new "
	+ "null package private protected public return static super switch this throw true try typeof var "
	+ "void while with yield runtime validate result args translateDeclaredError Array Object BigInt "
	+ "Number String Boolean Error TypeError RangeError Uint8Array Promise undefined NaN Infinity __proto__"
).split(" "));

/**
 * Escape punctuation and prevent shadowing wrapper locals.
 *
 * @param {string} name Lean or reviewed input name.
 */
const identifier = name => {
	const escaped = name.replace(/[^a-zA-Z0-9_]/gu, char => "_u" + char.codePointAt(0)?.toString(16) + "_");
	return reserved.has(escaped) || /^[0-9]/u.test(escaped) ? "_" + escaped : escaped;
};

/**
 * Keep ordinary and reviewed names, escaping collisions for a strict ES module.
 *
 * @param {import("../../binding-ir/public-parameters.mjs").PublicFunction} fn Binding IR declaration, including any receiver.
 */
export const javascriptParameterNames = fn => publicParameterNames(fn, identifier);

/**
 * Only the copied-call renderer uses this view. Its input digest remains the IR's.
 *
 * @param {{ declarations: import("../../binding-ir/public-parameters.mjs").PublicFunction[] }} ir Validated copied Binding IR.
 */
export const javascriptSignatures = ir => ({
	...ir
	, declarations: ir.declarations.map(fn => {
		const names = javascriptParameterNames(fn);
		if(!names) return fn;
		const offset = Number(Boolean(fn.receiver));
		return { ...fn, parameters: fn.parameters.map((p, i) => ({ ...p, name: names[i + offset] })) };
	})
});
