/** @file Native editor help for npm bindings. Treat all authored prose as text. */
import { javascriptParameterNames } from "./parameter-names.mjs";

import { constraints, editorOverview, editorText } from "../../binding-ir/editor-docs.mjs";
export { constraints, editorText };

/**
 * @typedef {import("../../binding-ir/editor-docs.mjs").Api} Api
 * @typedef {import("../../binding-ir/editor-docs.mjs").Operation} Operation
 * @typedef {import("../../binding-ir/editor-docs.mjs").Ref} Ref
 * @typedef {import("../../binding-ir/editor-docs.mjs").Rule} Rule
 */

/**
 * Build help for one exported operation using only package-local links.
 *
 * @param {Api} ir Original binding metadata.
 * @param {Operation} fn Original slots, before projecting host names.
 * @param {boolean} member Receiver is implicit on owner methods.
 * @returns {string|null} Null preserves the legacy layout for archived contracts.
 */
export function editorComment(ir, fn, member = false)
{
	const extra = fn.source.extensions;
	const names = javascriptParameterNames(fn);
	if(!names && (fn.parameters.length || fn.receiver || !extra["lean-lang.org/source-position"])) return null;
	const slots = names ?? [];
	const visible = slots.slice(Number(Boolean(fn.receiver)));
	const owned = ir.schemaVersion === 4;
	const definitions = new Map(ir.types.map(type => [type.id, type]));
	const metadata = owned ? "./metadata/compiler/binding-ir.json" : "./metadata/binding-ir.json";
	const lines = editorOverview(ir, fn, slots, " [Source metadata](" + metadata + ")");

	/** @type {{parameters?: Rule[], result?: Rule}} */
	const rules = extra["lean-lang.org/refinements"] ?? {};
	/**
	 * Match each nominal reference to the public type in this direction.
	 *
	 * @param {Ref} type Transport type.
	 * @param {boolean} result Is this an output?
	 * @returns {string} Text with generated symbol links.
	 */
	const describe = (type, result) => {
		const def = definitions.get(type.id ?? "");
		if(def)
		{
			const suffix = !owned || def.kind === "resource" ? ""
				: def.kind === "callback" ? result ? "Lease" : "" : result ? "" : "Input";
			return "{@link " + def.name + suffix + "}";
		}
		if(type.kind === "primitive") return type.name === "nat" ? "Nonnegative integer" : type.name ?? "Value";
		const inner = type.arguments?.map(child => describe(child, result)) ?? [];
		if(type.constructor === "result") return "An ok value (" + inner[0] + ") or an error (" + inner[1] + ")";
		return type.constructor + " of " + inner.join(", ");
	};
	const params = fn.receiver ? [fn.receiver, ...fn.parameters] : fn.parameters;
	for(const [index, site] of params.entries())
	{
		const receiver = index === 0 && fn.receiver;
		const parts = [describe(site.type, false) + "."];
		if(site.optional) parts.push("Optional.");
		if(site.ownership === "transfer") parts.push("Transfers ownership at handoff.");
		else if(site.ownership === "borrow") parts.push("Borrowed for the call.");
		else if(site.ownership === "lease") parts.push("Requires a live lease.");
		const facts = constraints(rules.parameters?.[index] ?? null, visible, receiver && member ? "the receiver" : slots[index]);
		if(facts.length) parts.push("Requires: " + editorText(facts.join("; ")) + ".");
		lines.push((receiver && member ? "Receiver: " : "@param " + slots[index] + " ") + parts.join(" "));
	}
	const { result } = fn;
	const returned = [describe(result.type, true) + "."];
	if(fn.resultMode === "promise") returned.unshift("Resolves to:");
	if(result.ownership === "borrow")
	{
		const anchor = result.lifetime?.scope === "receiver" ? member ? "the receiver" : slots[0]
			: visible[fn.parameters.findIndex(p => p.name === result.lifetime?.anchor)];
		returned.push(anchor ? "Borrowed from " + anchor + "; expires with its owner." : "Borrowed value.");
	}
	else if(result.ownership === "lease" || result.ownership === "transfer") returned.push("Dispose when finished.");
	const facts = constraints(rules.result ?? null, visible, "the result");
	if(facts.length) returned.push(editorText(facts.join("; ")) + ".");
	lines.push("@returns " + returned.join(" "));
	if(params.length) lines.push("@throws If an argument fails a boundary check.");
	for(const error of ir.errors)
		if(fn.failure.errors.includes(error.id))
			lines.push("@throws " + (error.category === "boundary" ? "A host callback failed." : "{@link " + error.name + "}"));
	return ["/**", ...lines.map(line => " *" + (line ? " " + line : "")), " */"].join("\n");
}
