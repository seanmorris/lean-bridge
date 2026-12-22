/** @file Editor prose, constraints, and theorem scopes shared by language adapters. */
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
 * @param {string[]} names Host spellings for dependent bounds.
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
 * Keep checked claims distinct from author declarations and reference links.
 *
 * @param {Api} ir Package metadata.
 * @param {Operation} fn Export with source metadata.
 * @param {string[]} slots Public argument names, including any receiver.
 * @param {string} metadataLink Renderer-owned suffix for an installed source link.
 */
export function editorOverview(ir, fn, slots, metadataLink = "")
{
	const extra = fn.source.extensions;
	const lines = [fn.documentation.summary, fn.documentation.details].filter(Boolean).map(editorText);
	const position = /** @type {{path?: string, startLine?: number}|null} */ (extra["lean-lang.org/source-position"]);
	if(position && /^(?:root\/)?(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.lean$/u.test(position.path ?? "")
		&& Number.isSafeInteger(position.startLine) && Number(position.startLine) > 0) {
		lines.push("", "Lean: " + editorText(fn.source.declaration) + " (" + position.path?.replace(/^root\//u, "") + ":"
			+ position.startLine + ")." + metadataLink);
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
	return lines;
}
