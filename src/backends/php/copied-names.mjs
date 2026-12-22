/**
 * Separate PHP class keywords from case-sensitive variables and public binders.
 *
 * @file
 */
import { parameterNamesKey, publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { constraints, editorOverview, editorText } from "../../binding-ir/editor-docs.mjs";

const keywords = new Set("__halt_compiler abstract and array as bool break callable case catch class clone const continue declare default die do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends false final finally float fn for foreach from function global goto if implements include include_once instanceof insteadof int interface isset iterable list match mixed namespace never new null object or parent print private protected public readonly require require_once resource return self static string switch throw trait true try unset use var void while xor yield".split(" "));
export const reservedPhpNames = new Set([...keywords, ..."bigint biginteger bytes leanbridgeerror leanclosure withrecovery internal this globals dispatch invoke".split(" ")]);
const forbiddenFields = new Set(["this", "GLOBALS", "_SERVER", "_GET", "_POST", "_FILES", "_COOKIE", "_SESSION", "_REQUEST", "_ENV", "__lbBudget"]);

/**
 * Escape keyword class names; registration separately rejects collisions.
 *
 * @param name - Original Lean type name.
 */
export const phpClassName = name => keywords.has(name.toLowerCase()) ? `${name}_` : name;

/**
 * Describe the Lean operation and its checked inputs before PHPDoc type tags.
 *
 * @param ir Package contract.
 * @param declaration Original Lean slots.
 * @param names Public PHP variable names without dollar signs.
 */
export const phpOverview = (ir, declaration, names) => {
	const extra = declaration.source.extensions;
	// Even historical zero-argument exports can have source positions. Only
	// a package with public binder metadata opts into the new PHPDoc layout.
	if(!extra[parameterNamesKey] && (names.length || !extra["lean-lang.org/source-position"]
		|| !ir.declarations.some(fn => fn.source.extensions[parameterNamesKey]))) return "";
	const slots = names.map(name => "$" + name);
	const lines = editorOverview(ir, declaration, slots);
	const rules = extra["lean-lang.org/refinements"];
	for(const [index, site] of declaration.parameters.entries())
	{
		const facts = constraints(rules?.parameters?.[index], slots, slots[index]);
		if(site.type.kind === "primitive" && site.type.name === "nat")
			facts.unshift(slots[index] + " must be a nonnegative integer");
		for(const fact of facts) lines.push(editorText(fact) + ".");
	}
	for(const fact of constraints(rules?.result, slots, "The result"))
		lines.push(editorText(fact) + ".");
	return lines.length ? lines.map(line => line ? " * " + line + "\n" : " *\n").join("") + " *\n" : "";
};

/**
 * Explain lifetimes using the same public names as the function signature.
 *
 * @param ir - Binding metadata.
 * @param declaration - Original export, if this is not a synthetic helper.
 * @param fn - PHP argument names and positional ownership rules.
 */
export const phpOwnedOverview = (ir, declaration, fn) => {
	if(!declaration?.source.extensions[parameterNamesKey]) return "";
	let overview = phpOverview(ir, declaration, fn.publicParameters);
	if(Number.isInteger(fn.anchor))
		overview += " * The result borrows from $" + fn.publicParameters[fn.anchor] + ". Closing that owner also closes the result.\n";
	if(fn.transfers?.length)
		overview += " * Once Lean receives " + fn.transfers.map(index => "$" + fn.publicParameters[index]).join(", ")
			+ ", you can no longer use the original handles. Call retain() first to keep a separate handle.\n";
	return overview;
};

/**
 * Escape public arguments without changing internal ABI or ownership slots.
 * A legacy declaration has no binder metadata and keeps its existing names.
 *
 * @param declaration Compiler or reviewed declaration with runtime slots.
 */
export const phpParameterNames = declaration => publicParameterNames(declaration, name => {
	const escaped = name.replace(/[^A-Za-z0-9_]/gu, char => "_u" + char.codePointAt(0).toString(16) + "_");
	if(forbiddenFields.has(escaped) || reservedPhpNames.has(escaped.toLowerCase())) return escaped + "_";
	return /^[0-9]/u.test(escaped) ? "_" + escaped : escaped;
});

/**
 * Preserve a source property name used by the generated named constructor.
 *
 * @param name - Original Lean field name, not a private C member.
 * @param fail - Source-aware diagnostic callback.
 */
export const phpFieldName = (name, fail) => {
	if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || forbiddenFields.has(name)) fail(`PHP field is reserved or invalid: ${name}`);
	return name;
};
