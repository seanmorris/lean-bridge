/** @file C11 argument names and plain-text editor help shared by public headers. */
import { cIdentifier, cKeywords } from "./generate.mjs";
import { constraints, editorOverview, editorText } from "../../binding-ir/editor-docs.mjs";
import { parameterNamesKey, publicParameterNames } from "../../binding-ir/public-parameters.mjs";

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
 * Describe exports in the installed, fixed-width header. The internal adapter
 * keeps its positional names. Its receiver, if present, is always called self.
 *
 * @param ir - Compiled package metadata.
 * @param declaration - Export being rendered.
 * @param prefix - Public C namespace.
 */
export const fixedWidthHelp = (ir, declaration, prefix) => {
	const slots = publicSlots(declaration, prefix, false, [
		"uintptr_t", "intptr_t", "handle", "token"
		, "ccall", "cwrap", "invoke", "dispatch", "webassembly"
	]);
	if(!slots && declaration.parameters.length) return null;
	const names = declaration.receiver ? slots?.slice(1) ?? [] : slots ?? [];
	const visible = declaration.receiver ? ["self", ...names] : names;
	const rules = declaration.source.extensions["lean-lang.org/refinements"];
	const checks = rules?.parameters.flatMap((rule, i) => constraints(rule, visible, names[i])) ?? [];
	const guidance = checks.length ? [
		...checks.map(line => editorText(line) + ".")
		, "Read the result only when the status is OK. Otherwise, check the error before the next call."
	] : undefined;
	return { names, comment: publicComment(ir, declaration, visible, guidance) };
};

/**
 * Host exports already contain only the checked, live parameters.
 *
 * @param prefix - Package namespace, without its separator.
 * @param parameters - Inputs in the public declaration, including any receiver.
 * @param reserved - Names of adjacent adapter arguments.
 */
export const hostSlots = (prefix, parameters, reserved = []) => publicSlots({
	parameters
	, source: { extensions: { [parameterNamesKey]: parameters.map(a => a.name) } }
}, prefix, false, ["intptr_t", "uintptr_t", ...reserved]);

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
	return cComment(lines);
};

/**
 * Avoid nested comments and C11 trigraphs, including a spliced newline.
 *
 * @param lines - Plain text from the editor model and generated guidance.
 */
export const cComment = lines => {
	const escape = text => text.replaceAll("/*", "/ *").replaceAll("*/", "* /").replace(/\?(?=\?)/gu, "? ");
	return "/**\n" + lines.map(line => line ? " * " + escape(line) : " *").join("\n") + "\n */";
};
