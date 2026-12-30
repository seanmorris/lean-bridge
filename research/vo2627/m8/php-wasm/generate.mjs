/**
 * Generate the C that lets the Zend extension reach the package's entry
 * points. The arguments are INCLUDE_DIR, LAYOUT_JSON and OUTPUT_DIR.
 *
 * PHP-Wasm has no FFI, so nothing can call a C function by its prototype at
 * run time. This script reads the installed headers and writes one typed C
 * stub per function. The wasm32 compiler then settles every calling
 * convention, including the 32-byte View token passed by value.
 *
 * It writes stubs-copies.inc and stubs-views.inc, each with its stubs and a
 * table of them, and layout.inc, which reports the size, alignment and field
 * offsets of all carrier types as the compiler laid them out.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [include, layoutPath, to] = process.argv.slice(2).map(path => resolve(path));
const header = name => readFileSync(join(include, name), "utf8");
// The extension writes this one by hand, because it takes a C callback.
const manual = new Set(["vo_visit"]);
const scalars = new Set(["int", "unsigned", "uint32_t", "size_t"]);

/**
 * Read every function prototype of a header.
 *
 * @param text - Header source.
 */
const prototypes = text => Array.from(text.matchAll(/^(int|uint32_t|size_t|void) (\w+)\(([^;]*)\);$/gmu), ([, result, name, list]) => {
	const parameters = list.trim() === "void" || manual.has(name) ? [] : list.split(",").map(text => text.trim());
	return { result, name, parameters };
});

/**
 * The C expression that turns one 32-bit argument word into a parameter.
 *
 * @param parameter - Declared parameter, with its name.
 * @param index - Position in the argument words.
 */
const argument = (parameter, index) => {
	const type = parameter.replace(/\w+$/u, "").trim();
	// The token travels by value. PHP passes the address of its 32 bytes.
	if(type === "vo_view") return `*(const vo_view *)a[${index}]`;
	assert.ok(type.endsWith("*") || scalars.has(type), `Unknown parameter type: ${parameter}`);
	return `(${type})a[${index}]`;
};

/**
 * Write the stubs and the table for one group of functions.
 *
 * @param functions - Prototypes to cover.
 */
const stubs = functions => {
	const lines = [];
	for(const { result, name, parameters } of functions)
	{
		const call = `${name}(${parameters.map(argument).join(", ")})`;
		const body = result === "void" ? `${call}; return 0;` : `return (int32_t)${call};`;
		lines.push(`static int32_t stub_${name}(const uint32_t *a) { (void)a; ${body} }`);
	}
	lines.push("static const ext_function ext_functions[] = {");
	for(const { result, name, parameters } of functions)
		lines.push(`  {"${name}", stub_${name}, ${parameters.length}, ${Number(result !== "void")}},`);
	lines.push("  EXT_EXTRA_FUNCTIONS", "};", "");
	return lines.join("\n");
};

const copies = [...prototypes(header("probe.h")), ...prototypes(header("probe-graph.h"))];
const declared = prototypes(header("views.h"));
const views = declared.filter(({ name }) => !manual.has(name));
assert.equal(copies.length, 34);
assert.equal(declared.length, 29);
assert.equal(views.length, 28);
assert.equal(copies.filter(({ name }) => name.endsWith("_graph")).length, 31);

// The same field list m5/build.mjs measures for the native package.
const fields = node => {
	const result = ["_bridge_owner", "_bridge_release"];
	if(node.kind === "option") result.push("has_value");
	if(node.kind === "variant") result.push("kind");
	if(node.element || node.kind === "primitive") result.push("data", "length");
	result.push(...node.fields.map(field => field.name));
	for(const item of node.cases) for(const field of item.fields) result.push(`cases.${item.name}.${field.name}`);
	return result;
};
const { graph } = JSON.parse(readFileSync(layoutPath, "utf8"));
assert.equal(graph.wordBits, 32);
assert.equal(graph.nodes.length, 53);
const rows = ["static void ext_layout_rows(smart_str *out)", "{"];
for(const node of graph.nodes)
{
	rows.push(`  smart_str_append_printf(out, "${node.name} %zu %zu", sizeof(${node.name}), _Alignof(${node.name}));`);
	for(const field of fields(node)) rows.push(`  smart_str_append_printf(out, " ${field}=%zu", offsetof(${node.name}, ${field}));`);
	rows.push("  smart_str_appendc(out, '\\n');");
}
rows.push("}", "");

mkdirSync(to, { recursive: true });
writeFileSync(join(to, "stubs-copies.inc"), stubs(copies));
writeFileSync(join(to, "stubs-views.inc"), stubs(views));
writeFileSync(join(to, "layout.inc"), rows.join("\n"));
console.log(JSON.stringify({ copies: copies.length, views: views.length, manual: [...manual], types: graph.nodes.length }));
