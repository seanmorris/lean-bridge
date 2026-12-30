/**
 * Generate the installed interfaces from the checked operation sets.
 *
 * @file
 */
import assert from "node:assert/strict";

const names = { checked: "CheckedNat", tree: "Tree", nested: "NestedTree", entries: "TreeEntries" };
const view = name => name[0].toUpperCase() + name.slice(1) + "View";

/**
 * Restrict edit signatures, result shapes and projection identities by site.
 *
 * @param methods - Closed site table.
 */
export function declarations(methods)
{
	const result = [
		'import type { Tree, TreeEntries, NestedTree, CheckedNat } from "@vo/probe";'
		, "declare const site: unique symbol;"
		, "declare const ticket: unique symbol;"
		, "export interface Ticket<V> { readonly [ticket]: V; close(): Promise<void> }"
		, "export interface Info { kind: 'checked'|'leaf'|'children'|'branch'|'entries'; size: number }"
		, "export interface Stats { owners: number; live: number; passes: number; snapshots: number; allocations: number }"
	];
	const roots = [];
	for(const { shape, name, operations } of methods)
	{
		const self = view(name), type = names[shape], child = shape === "entries" ? "TreeView" : self;
		const args = {
			child: "index: number", retain: "", snapshot: "", passBack: "", close: ""
			, replaceFields: "next: " + type
			, replaceElement: "index: number, next: " + child
			, replaceVariant: "next: " + self
			, lookup: "key: string"
			, insert: "key: string, next: " + child
			, remove: "key: string"
		};
		const returns = { child: child + " | undefined", lookup: child + " | undefined", snapshot: type, close: "void" };
		roots.push("  " + name + "(value: " + type + "): Promise<" + self + ">;");
		result.push("export interface " + self + " {", "  readonly [site]: '" + name + "';"
			, "  info(): Promise<Info>;"
			, "  transfer(): Promise<Ticket<" + self + ">>;"
			, "  visit<T>(fn: (v: " + self + ") => T | Promise<T>): Promise<T>;");
		for(const op of operations.slice(1))
		{
			assert.ok(Object.hasOwn(args, op));
			result.push("  " + op + "(" + args[op] + "): Promise<" + (returns[op] ?? self) + ">;");
		}
		result.push("}");
	}
	result.push("export interface Session {", ...roots, "  take<V>(ticket: Ticket<V>): Promise<V>;"
		, "  failAfter(n: number | null): Promise<void>;", "  stats(): Promise<Stats>;", "  close(): Promise<void>;", "  retire(): Promise<void>;"
		, "}", "export declare function createViews(): Promise<Session>;", "");
	return result.join("\n");
}

/**
 * Share the existing bounded copy codec and descriptor checks verbatim.
 *
 * @param methods - Closed site table.
 * @param types - Graph transport types.
 * @param id - Generated component identity.
 * @param sha - Runner digest.
 * @param source - M4 transport source.
 * @param host - M5 host validation source.
 */
export function client(methods, types, id, sha, source, host)
{
	const part = (file, from, through) => {
		const start = file.indexOf(from), end = file.indexOf(through, start);
		assert.ok(start >= 0 && end > start);
		return file.slice(start, end);
	};
	return [
		'import { types } from "node:util";'
		, 'import { fileURLToPath } from "node:url";'
		, 'import { connect } from "@vo/live-runtime";'
		, 'import * as checkers from "./validators.mjs";'
		, part(host, "const check =", "/**")
		, part(source, "const cap =", "requireValue(hash(binary)")
		, "const names = " + JSON.stringify(names) + ";"
		, "function codec(types) {"
		, "function pack(type, value) {"
		, part(source, "const chunks =", "word(version);")
		, "encode(type, value, 0); return Buffer.concat(chunks, length); }"
		, "function unpack(type, data) { let remaining;"
		, part(source, "let offset = 0;", "const value = read(root.result")
		, "const value = read(type, 0); requireValue(offset === data.length); return value; }"
		, "const validate = (m, v) => checkers['assert' + names[m.shape]](v, m.name);"
		, "return { encode(m, v) { validateData(v); validate(m, v); return pack(m.type, v); },"
		, "decode(m, bytes) { const v = unpack(m.type, bytes); validate(m, v); return v; } }; }"
		, "const plan = " + JSON.stringify({ methods, id, sha }) + ";"
		, 'const binary = fileURLToPath(new URL("./session", import.meta.url));'
		, "const io = codec(" + JSON.stringify(types) + ");"
		, "export const createViews = () => connect({ binary, ...plan, ...io });", ""
	].join("\n");
}
