/** @file C11 argument names and plain-text editor help shared by public headers. */
import { cIdentifier, cKeywords } from "./generate.mjs";
import { editorOverview } from "../../binding-ir/editor-docs.mjs";
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";

/**
 * Keep names in public signatures without hiding a typedef or wrapper target.
 *
 * @param declaration - Checked export with runtime names and any receiver.
 * @param prefix - Package namespace.
 * @param owned - Reserve names for ownership arguments.
 * @param reserved - Additional parameter names used by the adapter.
 */
export const publicSlots = (declaration, prefix, owned = false, reserved = []) => publicParameterNames(declaration, raw => {
	const id = cIdentifier(raw) || "value";
	if(/^\d/u.test(id)) return "p_" + id;
	if(owned && (id === "owner" || id === "session" || id.endsWith("_owner"))) return id + "_input";
	if(reserved.includes(id) || cKeywords.has(id) || /^(?:out|error|issue|self|errno|stdin|stdout|stderr|size_t|u?int\d+_t)$/u.test(id)
		|| id.startsWith(prefix + "_") || /^(?:mp[zqfn]|gmp)_/u.test(id)) return id + "_";
	return id;
});

/**
 * Render a plain C comment without interpreting author text as markup.
 *
 * @param ir - Compiler metadata.
 * @param declaration - Checked export.
 * @param names - Names in the public C header.
 * @param guidance - Additional call and cleanup rules.
 */
export const publicComment = (ir, declaration, names, guidance) => {
	const lines = editorOverview(ir, declaration, names);
	if(!lines.length) lines.push("Lean export: " + declaration.source.declaration + ".");
	lines.push("", ...guidance ?? ["Read the result only when the status is OK. Otherwise, check the error before the next call."]);
	// Avoid nested comments and C11 trigraphs, including a spliced newline.
	const escape = text => text.replaceAll("/*", "/ *").replaceAll("*/", "* /").replace(/\?(?=\?)/gu, "? ");
	return "/**\n" + lines.map(line => line ? " * " + escape(line) : " *").join("\n") + "\n */";
};
