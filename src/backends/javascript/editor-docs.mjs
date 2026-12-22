/** @file Native editor help for npm bindings. Treat all authored prose as text. */
import { javascriptParameterNames } from "./parameter-names.mjs";

/**
 * @typedef {{summary: string, details: string}} Prose
 * @typedef {{id: string, name: string, kind: string, source: {extensions: Record<string, unknown>}}} Definition
 * @typedef {{kind: string, id?: string, name?: string, constructor?: string, arguments?: Ref[]}} Ref
 * @typedef {{type: Ref, ownership: string, lifetime: {scope: string, anchor: string|null}|null, optional?: boolean}} Site
 * @typedef {{kind: string, constructor?: string|null, field?: string, bound?: string, parameter?: number,
 * fields?: {name: string, refinement: Rule}[], cases?: {name: string, fields: {name: string, refinement: Rule}[]}[],
 * arguments?: Rule[]}|null} Rule
 * @typedef {{id: string, name: string, documentation: Prose, receiver: Site|null, parameters: (Site & {name: string})[],
 * result: Site, resultMode: string, assurance: string[], failure: {errors: string[]},
 * source: {declaration: string, extensions: Record<string, unknown>}}} Operation
 * @typedef {{schemaVersion: number, types: Definition[], errors: {id: string, name: string, category: string}[],
 * assurance: {id: string, subject: string, state: string, claim: string, assumptions: string[], theorems: string[]}[]}} Api
 */

/**
 * No authored tags, Markdown links, control characters, or host paths. Only
 * renderer-owned tags and links may be interpreted by the language service.
 *
 * @param {string} value Untrusted prose.
 */
export const editorText = value => value
	.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
	.replace(/(?:[A-Za-z]:[\\/]|\\\\|\/)(?:[^\s/\\]+[\\/])+[^\s]*/gu, "(path omitted)")
	.replace(/\*\//gu, "* /")
	.replace(/\b([a-z][a-z0-9+.-]*):(?=\S)/giu, "$1：")
	.replace(/[<>{}\x60@\]\\&]/gu, c => String.fromCodePoint(0xfee0 + c.charCodeAt(0)))
	.trim();

/**
 * Describe only constraints present in compiler metadata.
 *
 * @param {Rule} rule Structural constraints from the compiler.
 * @param {string[]} names JS spellings for dependent bounds.
 * @param {string} path Position inside the value.
 * @returns {string[]} One condition per constrained position.
 */
export function constraints(rule, names, path = "value")
{
	if(!rule) return [];
	const facts = [];
	switch(rule.kind)
	{
		case "fin": return [path + " is below " + rule.bound];
		case "fin-parameter": return [path + " is below " + names[Number(rule.parameter)]];
		case "fin-field": return [path + " is below field " + rule.field];
		case "subtype":
		case "checked-record":
			facts.push(rule.constructor ? path + " must be accepted by " + rule.constructor
				: path + " is returned without its Lean proof");
			break;
	}
	for(const field of rule.fields ?? [])
		facts.push(...constraints(field.refinement, names, path + "." + field.name));
	for(const branch of rule.cases ?? [])
		for(const field of branch.fields)
			facts.push(...constraints(field.refinement, names, path + "." + branch.name + "." + field.name));
	for(const [index, child] of (rule.arguments ?? []).entries())
	{
		if(rule.kind === "array" || rule.kind === "list")
		{
			if(child?.kind === rule.kind && child.arguments?.length === 1)
				facts.push(...constraints(child.arguments[0], names, "each item in the inner " + rule.kind + "s of " + path));
			else facts.push(...constraints(child, names, "each item in " + path));
			continue;
		}
		const suffix = rule.kind === "tuple" ? "[" + index + "]" : rule.kind === "result" ? index ? ".error" : ".ok"
			: rule.kind === "option" ? ".some" : rule.kind === "host-null" ? " when present" : " element";
		facts.push(...constraints(child, names, path + suffix));
	}
	return facts;
}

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
	const lines = [fn.documentation.summary, fn.documentation.details].filter(Boolean).map(editorText);
	const position = /** @type {{path?: string, startLine?: number}|null} */ (extra["lean-lang.org/source-position"]);
	if(position && /^root\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.lean$/u.test(position.path ?? "")
		&& Number.isSafeInteger(position.startLine) && Number(position.startLine) > 0) {
		const metadata = owned ? "./metadata/compiler/binding-ir.json" : "./metadata/binding-ir.json";
		lines.push("", "Lean: " + editorText(fn.source.declaration) + " (" + position.path?.slice(5) + ":"
			+ position.startLine + "). [Source metadata](" + metadata + ")");
		}
	for(const item of ir.assurance)
	{
		if(item.subject !== fn.id || !fn.assurance.includes(item.id)) continue;
		lines.push("", editorText("Declared assurance (" + item.state + "): " + item.claim));
		if(item.theorems.length) lines.push(editorText("Theorems: " + item.theorems.join(", ")));
		if(item.assumptions.length) lines.push(editorText("Assumptions: " + item.assumptions.join("; ")));
	}
	const selections = extra["lean-lang.org/checked-claims"];
	const selected = new Set();
	if(Array.isArray(selections) && selections.length)
	{
		lines.push("", "Lean theorems (see source metadata for statements, assumptions, and axioms):");
		for(const claim of selections)
		{
			const scope = claim.parameter === null ? "Calling " + editorText(fn.name)
				: "Building " + slots[claim.parameter] + " with " + editorText(claim.subject);
			lines.push("- " + scope + " — " + editorText(claim.theorem));
			selected.add(claim.theorem);
		}
	}
	const references = extra["lean-lang.org/theorem-references"];
	const related = Array.isArray(references) ? references.filter(name => !selected.has(name)) : [];
	if(Array.isArray(related) && related.length)
		lines.push("", "Related theorems (references only): " + editorText(related.join(", ")));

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
