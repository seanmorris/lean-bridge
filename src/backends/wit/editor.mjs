/** @file Names and documentation for the public WIT interface. */
import { constraints, editorOverview, editorText } from "../../binding-ir/editor-docs.mjs";
import { parameterNamesKey, publicParameterNames } from "../../binding-ir/public-parameters.mjs";

/**
 * Keep the C ABI labels private. Use underscores during collision handling:
 * the shared allocator adds _2, _3, etc. Render every separator as a dash.
 *
 * @param declaration - Checked Lean export.
 * @param reserved - WIT keywords.
 */
export const witSlots = (declaration, reserved) => publicParameterNames(declaration, name => {
	let label = name.replace(/([a-z0-9])([A-Z])/gu, "$1_$2").toLowerCase()
		.replace(/[^a-z0-9]+/gu, "_").replace(/^_+|_+$/gu, "") || "input";
	if(/^\d/u.test(label)) label = "input_" + label;
	return reserved.has(label) ? label + "_input" : label;
})?.map(name => name.replaceAll("_", "-"));

/**
 * Document public functions only. Synthesized default calls have fewer
 * arguments, so refer to the full signature instead of guessing claim slots.
 *
 * @param ir - Compiler-checked declarations and assurance metadata.
 * @param fn - Public interface entry.
 */
export function witHelp(ir, fn)
{
	const d = fn.declaration;
	if(!d) return "";
	// Preserve the original wire projection when replaying positional IR.
	if((d.parameters.length || fn.defaultOf) && !d.source.extensions[parameterNamesKey]) return "";
	if(fn.defaultOf)
		return "  /// Uses Lean defaults for the last " + fn.omitted + (fn.omitted === 1 ? " argument.\n" : " arguments.\n");
	const slots = fn.parameters.map(p => p.witName);
	const lines = editorOverview(ir, d, slots);
	const rules = d.source.extensions["lean-lang.org/refinements"];
	for(const [i, rule] of (rules?.parameters ?? []).entries())
		for(const fact of constraints(rule, slots, slots[i])) lines.push(editorText(fact) + ".");
	for(const [i, p] of fn.parameters.entries())
		if(p.copy.borrowed) lines.push("Borrow " + slots[i] + " for this call only.");
	if(fn.resultCopy.resource && !fn.resultCopy.borrowed) lines.push("Drop the returned resource when you finish using it.");
	return lines.filter(Boolean).map(line => "  /// " + line + "\n").join("");
}
