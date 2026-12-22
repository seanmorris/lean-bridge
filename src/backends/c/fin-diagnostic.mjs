/**
 * Render bounded-integer rejection paths without borrowing stack storage or formatting user text.
 *
 * @file
 */
import { assertRejectionLabels } from "../../abi/refinements.mjs";
import { parameterNamesKey } from "../../binding-ir/public-parameters.mjs";
import { sha256 } from "../../capsule/node.mjs";

/**
 * Private companion to a copied call. The public C function stays unchanged.
 *
 * @param fn C function descriptor.
 * @param refinements Expanded parameter trees, including bounds on record fields.
 */
export const checkedCallSymbol = (fn, refinements) => {
	const extra = fn.declaration.source.extensions;
	if(!extra[parameterNamesKey] || !refinements?.parameters.some(Boolean)) return null;
	return "lb_checked_" + sha256(fn.name + ":" + fn.declaration.id).slice(0, 24);
};

/**
 * Keep machine-readable rejection data separate from the original C message.
 * Only generated indices are dynamic. Each failing branch owns its buffer.
 *
 * @param fn C function descriptor.
 * @param argument Original argument position.
 */
export const checkedRejection = (fn, argument) => {
	const labels = fn.declaration.source.extensions["lean-lang.org/rejections"];
	if(labels) assertRejectionLabels(labels);
	return (message, path, site) => {
		const label = labels?.find(row => row.constructor === site.constructor);
		const fin = site.kind === "fin" || site.kind === "fin-parameter";
		const code = fin ? "validation.fin" : label?.code ?? "validation.rejected";
		const parameters = !fin ? {} : site.kind === "fin" ? { bound: site.bound } : { boundArgument: site.parameter };
		const indices = [], segments = [];
		for(const part of path.slice(1))
		{
			if(typeof part !== "string")
			{
				indices.push(part.index);
				segments.push(null);
			}
			else if(part === "?") segments.push("value");
			else if(part.startsWith(".")) for(const field of part.slice(1).split("."))
				segments.push(/^\d+$/u.test(field) ? Number(field) : field);
		}
		if(label) segments.push(label.field);
		if(segments.some(s => typeof s === "string" && !/^[a-zA-Z_]\w*$/u.test(s)))
			throw new TypeError("Invalid checked input path");
		const fields = segments.map(part => part === null ? "%zu" : JSON.stringify(part));
		const metadata = JSON.stringify(parameters);
		if(metadata.includes("%")) throw new TypeError("Unexpected directive in checked bound");
		const literal = JSON.stringify(`[${argument},"${code}",[${fields.join(",")}],${metadata}]`);
		const detail = indices.length ? `static _Thread_local char detail[sizeof(${literal}) + ${indices.length} * 3 * sizeof(size_t)];
      (void)snprintf(detail, sizeof(detail), ${literal}, ${indices.join(", ")}); *_lb_issue = detail;`
			: `*_lb_issue = ${literal};`;
		return `{ if (_lb_issue) { ${detail} } return lb_invalid(error, ${message}); }`;
	};
};

/**
 * Emit a rejection with literal field/case names and the actual array/list indices.
 * Static paths remain string literals. Indexed paths use leaf-local thread storage sized
 * from the complete format literal and a conservative decimal size_t bound, including NUL.
 *
 * @param options - The failed leaf and the caller's rejection statement.
 * @param options.path - Literal path segments and generated index expressions.
 * @param options.bound - Exact decimal Fin bound.
 * @param options.name - Unique generated C identifier for the failed leaf.
 * @param options.indent - Indentation of the enclosing condition.
 * @param options.reject - Generate a rejection from a C string expression.
 */
export const finDiagnosticRejection = ({ path, bound, name, indent, reject }) => refinementDiagnosticRejection({ path, suffix: ` is not below its Fin ${bound} bound`, name, indent, reject });

/**
 * Emit a leaf's rejection without treating source text as a printf directive.
 *
 * @param options - Failed leaf and rejection renderer.
 * @param options.path - Literal path segments and generated indices.
 * @param options.suffix - Literal diagnostic suffix.
 * @param options.name - Unique generated buffer identifier.
 * @param options.indent - Indentation of the enclosing condition.
 * @param options.reject - Render rejection from a C string expression.
 */
export const refinementDiagnosticRejection = ({ path, suffix, name, indent, reject }) => {
	const indices = path.filter(part => typeof part !== "string").map(part => part.index);
	if(!indices.length) return reject(JSON.stringify(path.join("") + suffix));
	// Source names can contain percent signs. Only generated indices are format directives.
	const format = JSON.stringify(path.map(part => typeof part === "string" ? part.replaceAll("%", "%%") : "%zu").join("") + suffix.replaceAll("%", "%%"));
	const buffer = `${name}_message`;
	return `{
${indent}  static _Thread_local char ${buffer}[sizeof(${format}) + ${indices.length} * 3 * sizeof(size_t)];
${indent}  (void)snprintf(${buffer}, sizeof(${buffer}), ${format}, ${indices.join(", ")});
${indent}  ${reject(buffer)}
${indent}}`;
};
