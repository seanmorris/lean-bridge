/**
 * Checks that script highlighting keeps the source text exactly and marks each kind of token.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { highlightScript } from "./script-highlight.mjs";

const root = new URL("../", import.meta.url);
const text = html => html.replace(/<[^>]+>/gu, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">")
	.replaceAll("&quot;", '"').replaceAll("&amp;", "&");
const tokens = (source, options) => [...highlightScript(source, options)
	.matchAll(/<span class="token-([a-z]+)">([^<]*)<\/span>/gu)].map(match => [match[1], text(match[2])]);
const kinds = new Set(["comment", "declaration", "keyword", "number", "string", "type"]);

test("every demo's example and generated declarations keep their exact text", async () => {
	const slugs = (await readdir(root, { withFileTypes: true }))
		.filter(entry => entry.isDirectory() && entry.name.startsWith("lean-")).map(entry => entry.name).sort();
	let examples = 0;
	let declarations = 0;
	for(const slug of slugs)
	{
		const example = await readFile(new URL(slug + "/example.mjs", root), "utf8").catch(() => null);
		if(example === null) continue;
		const html = highlightScript(example);
		assert.equal(text(html), example, slug + "/example.mjs");
		// Only spans this page styles, never nested, and no markup from the source itself.
		for(const tag of html.match(/<[^>]*>/gu) ?? [])
		{
			const kind = /^<span class="token-([a-z]+)">$/u.exec(tag)?.[1];
			assert.ok(tag === "</span>" || kinds.has(kind), slug + ": " + tag);
		}
		assert.doesNotMatch(html, /<span[^>]*>[^<]*<span/u, slug);
		assert.ok(tokens(example).some(([kind]) => kind === "keyword"), slug);
		examples++;
		const record = await readFile(new URL(slug + "/runtime/package-info.json", root), "utf8").catch(() => null);
		if(record === null) continue;
		const { types } = JSON.parse(record);
		assert.equal(text(highlightScript(types, { typescript: true })), types, slug + " declarations");
		declarations++;
	}
	assert.ok(examples >= 20, "examples checked: " + examples);
	assert.ok(declarations >= 20, "declaration files checked: " + declarations);
});

test("keywords, declared names, types, numbers, strings, and comments are marked", () => {
	const source = [
		'import { parse } from "@lean-bridge/yaml";'
		, "/** Read one setting. */"
		, "export async function readPort(text)"
		, "{"
		, "\tconst limit = 0x1F + 12n + 1_000.5e3; // the limit"
		, "\tif(text === null) throw new Error(`no ${ text ?? `none` } port`);"
		, "\treturn text;"
		, "}"
	].join("\n");
	assert.equal(text(highlightScript(source)), source);
	assert.deepEqual(tokens(source), [
		["keyword", "import"], ["keyword", "from"]
		, ["string", '"@lean-bridge/yaml"']
		, ["comment", "/** Read one setting. */"]
		, ["keyword", "export"], ["keyword", "async"]
		, ["keyword", "function"], ["declaration", "readPort"]
		, ["keyword", "const"], ["number", "0x1F"], ["number", "12n"]
		, ["number", "1_000.5e3"]
		, ["comment", "// the limit"]
		, ["keyword", "if"], ["keyword", "null"], ["keyword", "throw"]
		, ["keyword", "new"], ["type", "Error"]
		, ["string", "`no ${ text ?? `none` } port`"]
		, ["keyword", "return"]
	]);
});

test("a name that only looks like a keyword stays plain", () => {
	assert.deepEqual(tokens("node.from = { as: 1, of: 2, default: 3 }; for(const of of list) {}"), [
		["number", "1"], ["number", "2"], ["keyword", "default"]
		, ["number", "3"], ["keyword", "for"], ["keyword", "const"]
		, ["keyword", "of"], ["keyword", "of"]
	]);
	// Without the TypeScript option, its words are ordinary JavaScript names.
	assert.deepEqual(tokens("const type = string, readonly = number;"), [["keyword", "const"]]);
	assert.deepEqual(tokens("function (callback) {}"), [["keyword", "function"]]);
});

test("TypeScript declarations mark their own keywords and built-in types", () => {
	const source = "export declare function parse(input: string, type?: number): Readonly<{ ok: readonly Value[] } | { error: string }>;\n"
		+ "export interface Value { kind: \"str\"; s: string; type: bigint }\n"
		+ "export type Result = unknown;";
	const options = { typescript: true };
	assert.equal(text(highlightScript(source, options)), source);
	assert.deepEqual(tokens(source, options), [
		["keyword", "export"], ["keyword", "declare"]
		, ["keyword", "function"], ["declaration", "parse"]
		, ["type", "string"], ["type", "number"], ["type", "Readonly"]
		, ["keyword", "readonly"], ["type", "Value"], ["type", "string"]
		, ["keyword", "export"], ["keyword", "interface"]
		, ["declaration", "Value"], ["string", '"str"']
		, ["type", "string"], ["type", "bigint"]
		, ["keyword", "export"], ["keyword", "type"]
		, ["declaration", "Result"], ["type", "unknown"]
	]);
});

test("a slash is a pattern after an operator and a division after a value", () => {
	assert.deepEqual(tokens("const p = /a[/]b\\//gu.test(s) ? x / y / 2 : (a + b) / 3;"), [
		["keyword", "const"], ["string", "/a[/]b\\//gu"]
		, ["number", "2"], ["number", "3"]
	]);
	assert.deepEqual(tokens("return /=+/u.test(text);"), [["keyword", "return"], ["string", "/=+/u"]]);
	// A slash with no closing slash on its line is left as it is.
	assert.deepEqual(tokens("x = / 2;\ny = 1;"), [["number", "2"], ["number", "1"]]);
});

test("markup in the source is escaped and unterminated tokens end where the text does", () => {
	const source = 'const html = "<b>&amp;</b>"; // a < b && c > d\nconst open = "no end\nconst block = 1; /* never closed';
	const html = highlightScript(source);
	assert.equal(text(html), source);
	assert.doesNotMatch(html.replace(/<\/?span[^>]*>/gu, ""), /[<>]/u);
	assert.deepEqual(tokens(source).filter(([kind]) => kind !== "keyword"), [
		["string", '"<b>&amp;</b>"'], ["comment", "// a < b && c > d"]
		, ["string", '"no end'], ["number", "1"]
		, ["comment", "/* never closed"]
	]);
	assert.equal(highlightScript(""), "");
});
