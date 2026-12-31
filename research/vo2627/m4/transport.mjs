/**
 * Generate the process adapter and the finite table consumed by Node.
 * The public C graph types stay intact on both sides of this adapter.
 *
 * @file
 */
import assert from "node:assert/strict";

/**
 * Produce one bounded reader and writer per physical type.
 *
 * @param graph - Checked native layout.
 * @param identity - Versioned bundle identifier.
 */
export function transport(graph, identity)
{
	const table = new Map(graph.nodes.map((n, i) => [n.id, { ...n, i }]));
	const lookup = id => table.get(id);
	const index = id => lookup(id).i;
	const proto = [], body = [], types = [];
	for(const { name, i, fields, kind, cases, element, ref } of table.values())
	{
		const read = [], write = [];
		const visit = (slot, key, pointer) => {
			const t = lookup(key);
			const address = pointer ? slot : "&" + slot;
			if(pointer)
			{
				read.push(`  ${t.name} *child${read.length} = reserve(1, sizeof(${t.name}));`);
				const child = "child" + (read.length - 1);
				read.push(`  ${slot} = ${child}; read${t.i}(${child}, d+1);`);
			}
			else read.push(`  read${t.i}(${address}, d+1);`);
			write.push(`  write${t.i}(${address});`);
		};
		const members = (rows, base) => {
			for(const f of rows) visit(base + f.name, f.type, f.storage === "pointer");
			return rows.map(f => [f.sourceName, index(f.type)]);
		};
		const type = { kind };
		if(kind === "primitive")
		{
			type.kind = ref.name;
			assert.ok(["nat", "string"].includes(ref.name));
			read.push("  v->length = get_word();"
				, "  void *p = reserve(v->length, sizeof *v->data);"
				, "  read_data(p, v->length * sizeof *v->data); v->data = p;");
			write.push("  put_word(v->length); write_data(v->data, v->length * sizeof *v->data);");
		}
		else if(kind === "array")
		{
			const t = lookup(element);
			type.element = t.i;
			read.push("  v->length = get_word(); if (v->length > nodes) exit(2);"
				, `  ${t.name} *p = reserve(v->length, sizeof *p); v->data = p;`
				, `  for (size_t j=0; j<v->length; ++j) read${t.i}(p+j, d+1);`);
			write.push("  put_word(v->length);", `  for (size_t j=0; j<v->length; ++j) write${t.i}(v->data+j);`);
		}
		else if(kind === "variant")
		{
			type.cases = [];
			read.push("  v->kind = get_word(); switch (v->kind) {");
			write.push("  put_word(v->kind); switch (v->kind) {");
			for(const c of cases)
			{
				for(const lines of [read, write]) lines.push(`  case ${c.tag}: {`);
				type.cases.push([c.sourceName, members(c.fields, "v->cases." + c.name + ".")]);
				for(const lines of [read, write]) lines.push("    break; }");
			}
			for(const lines of [read, write]) lines.push("  default: exit(1); }");
		}
		else
		{
			assert.ok(["option", "tuple", "record"].includes(kind));
			if(kind === "option")
			{
				read.push("  uint32_t flag = get_word(); if (flag > 1) exit(1); v->has_value = flag; if (!flag) return;");
				write.push("  put_word(v->has_value); if (!v->has_value) return;");
			}
			type.fields = members(fields, "v->");
		}
		types.push(type);
		const reader = `static inline void read${i}(${name} *v, size_t d)`;
		const writer = `static inline void write${i}(const ${name} *v)`;
		proto.push(reader + ";", writer + ";");
		body.push(reader + " {", "  enter(d);", ...read, "}", writer + " {", ...write, "}");
	}
	const roots = {};
	body.push("static uint32_t dispatch(uint32_t op) {", " switch(op) {");
	for(const [i, r] of graph.roots.entries())
	{
		const result = lookup(r.result);
		roots[r.bindingId] = { op: i, parameters: r.parameters.map(index), result: result.i };
		body.push(` case ${i}: {`);
		const args = r.parameters.map((id, j) => {
			const n = lookup(id);
			body.push(`  ${n.name} a${j} = {0}; read${n.i}(&a${j}, 0);`);
			return "&a" + j;
		});
		body.push("  if (getchar() != EOF) return 1;"
			, `  ${result.name} out = {0};`
			, `  uint32_t status = ${r.name}_graph(${args.join(", ")}, &out);`
			, `  if (!status) write${result.i}(&out);`
			, `  ${result.name}_clear(&out); return status; }`);
	}
	body.push(" default: return 1; }", "}", "");
	const header = [
		"#pragma once", '#include "probe-graph.h"', "#define PROBE_ABI 1u"
		, `#define PROBE_ID "${identity}"`
		, "int probe_open(uint32_t version, const char *identity);"
		, "size_t probe_live(void);", "void probe_fail_after(size_t count);", ""
	].join("\n");
	return { dispatch: [...proto, ...body].join("\n"), header, table: { version: 1, identity, types, roots } };
}
