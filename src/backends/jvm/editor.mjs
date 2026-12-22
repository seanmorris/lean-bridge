/** @file Names and documentation shared by public Java and Kotlin entry points. */
import { constraints, editorOverview, editorText } from "../../binding-ir/editor-docs.mjs";
import { parameterNamesKey, publicParameterNames } from "../../binding-ir/public-parameters.mjs";

// Both languages compile the same public signature. Don't let a binder shadow a
// package root, the runtime dispatcher, or a name used in a default expression.
const reserved = new Set(("abstract as assert boolean break byte case catch char class const continue default do double else enum extends false final finally float for fun goto if implements import in instanceof int interface is long native new null object package private protected public record return sealed short static strictfp super switch synchronized this throw throws transient true try typealias typeof val var void volatile when while yield permits Runtime java kotlin org _GraphCalls _GraphTypes _CallableGraphRuntime _CallableGraphNative _KotlinCallableGraphApiCalls _OwnedLoader").split(" "));

/**
 * Use the same spelling for Kotlin named calls, Javadoc, and MethodParameters.
 *
 * @param declaration - Author-facing declaration, not the C projection.
 */
export const jvmParameterNames = declaration => publicParameterNames(declaration, name => {
	const escaped = name.replace(/[^A-Za-z0-9_]/gu, char => "_u" + char.codePointAt(0).toString(16) + "_");
	if(/^_+$/u.test(escaped)) return "input" + escaped;
	if(reserved.has(escaped)) return escaped + "_";
	return /^\d/u.test(escaped) ? "_" + escaped : escaped;
});

/**
 * Keep constructor claims separate from operation guarantees. Don't change
 * documentation for packages built before public binders were recorded.
 *
 * @param ir - Package metadata.
 * @param declaration - Original source operation.
 * @param names - Legal host identifiers in call order.
 * @param kotlin - Emit KDoc rather than Javadoc.
 * @param existing - Generated JVM alias documentation.
 * @param ownership - Public owned call with zero-based owner and transfer slots.
 */
export function jvmDocs(ir, declaration, names, kotlin = false, existing = "", ownership = null)
{
	const extra = declaration.source.extensions;
	const indent = kotlin ? "        " : "    ";
	const moved = ownership?.transfers?.map(i => names[i]).join(", ");
	if(!extra[parameterNamesKey] && !extra["lean-bridge.dev/host-members"] && (names.length || !extra["lean-lang.org/source-position"]
		|| !ir.declarations.some(fn => fn.source.extensions[parameterNamesKey])))
		return moved ? `${indent}/** Consumes resource leases in ${moved} at the Lean call boundary. Shared aliases close; independent retains survive. Pre-handoff errors preserve ownership. */\n` : existing;
	const lines = editorOverview(ir, declaration, names);
	if(ownership?.anchor !== undefined)
	{
		const owner = names[ownership.anchor];
		lines.push("", "The result borrows from " + owner + ". Transferring that owner or closing its last shared handle invalidates the result."
			, "Call retain() on the result to keep an independent handle.");
	}
	if(moved) lines.push("", "Once Lean receives " + moved + ", the original handles and their shared aliases close."
		, "If validation fails before the transfer, you can still use the originals."
		, "Call retain() first to keep an independent handle.");
	const rules = extra["lean-lang.org/refinements"];
	for(const [index, site] of declaration.parameters.entries())
	{
		const name = names[index + Number(Boolean(declaration.receiver))];
		if(site.type.kind === "primitive" && site.type.name === "nat") lines.push(name + " must be a nonnegative integer.");
		for(const fact of constraints(rules?.parameters?.[index], names, name))
			lines.push(editorText(fact) + ".");
	}
	for(const fact of constraints(rules?.result, names, "The result")) lines.push(editorText(fact) + ".");
	if(!lines.length) return existing;
	// KDoc supports nested comments. A stray opener can swallow the declaration.
	const body = lines.map(line => indent + " *" + (line ? " " + line.replaceAll("/*", "/ *") : "")).join("\n");
	return existing ? existing.replace("/**", () => "/**\n" + body + "\n" + indent + " *")
		: indent + "/**\n" + body + "\n" + indent + " */\n";
}
