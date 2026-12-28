/** @file Copy the exact parser and dumper source closure, without loading upstream Lake configuration. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { scannerProofs } from "./scanner-proofs.mjs";

const revision = "122064d0c853be8d6c2f4cd255c6fcd67acc4ae8";
const [checkout, destination, mode] = process.argv.slice(2);
const root = resolve(destination);
const source = path => execFileSync("git", ["-C", checkout, "show", revision + ":" + path]);
mkdirSync(root);
const oracle = mode === "--oracle";
if(mode && !oracle && mode !== "--web") throw new TypeError("Use --oracle or --web");
const entry = oracle ? "Oracle" : "Pilot";
for(const file of oracle ? ["Oracle.lean", "lakefile.toml"] : ["Pilot.lean", "lean-bridge.exports.json", "lakefile.toml"])
	copyFileSync(join(import.meta.dirname, file), join(root, file));
copyFileSync(join(import.meta.dirname, "../../lean-toolchain"), join(root, "lean-toolchain"));
if(mode === "--web")
{
	const path = join(root, "lean-bridge.exports.json");
	const config = JSON.parse(readFileSync(path, "utf8"));
	config.targets = { npm: { name: "@lean-bridge/l4yaml", version: "0.1.0" } };
	writeFileSync(path, JSON.stringify(config));
}
writeFileSync(join(root, "LICENSE"), source("LICENSE"));

// The pilot carries two dumper fixes that the pinned release predates.
// The reference tree for Oracle.lean keeps the upstream file unchanged.
const backport = {
	path: "L4YAML/Output/Dump.lean"
	, patch: "dump-keys.patch"
	, before: "08d2b787049e2a52d8a2b880651db728b6f8788c8abed8aeac67deb293fbfc12"
	, after: "1695d268299bb77b9e3e88b720cac81c83ed5d9215d390d6cdbc72689b8d343b"
};
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

/**
 * Apply the reviewed unified diff exactly and return the patched bytes.
 * Every context and removed line must match at its stated position. There
 * is no fuzz and no offset search, and both digests are checked.
 *
 * @param original - Source bytes at the pinned revision.
 */
function applyBackport(original)
{
	if(sha256(original) !== backport.before) throw new Error("Unexpected upstream " + backport.path);
	const lines = original.toString("utf8").split("\n");
	const patch = readFileSync(join(import.meta.dirname, backport.patch), "utf8").split("\n");
	if(patch.at(-1) === "") patch.pop();
	const output = [];
	let next = 0;
	let index = patch.findIndex(line => line.startsWith("@@ "));
	if(index < 0) throw new Error("No hunk in " + backport.patch);
	while(index < patch.length)
	{
		const header = /^@@ -(\d+),(\d+) \+\d+,\d+ @@/u.exec(patch[index++]);
		if(!header) throw new Error("Malformed hunk in " + backport.patch);
		const start = Number(header[1]) - 1;
		if(start < next) throw new Error("Overlapping hunk in " + backport.patch);
		output.push(...lines.slice(next, start));
		next = start;
		for(; index < patch.length && !patch[index].startsWith("@@ "); index++)
		{
			const kind = patch[index][0] ?? " ";
			const text = patch[index].slice(1);
			if(kind === "+")
			{
				output.push(text);
				continue;
			}
			if(kind !== " " && kind !== "-") throw new Error("Malformed line in " + backport.patch);
			if(lines[next] !== text) throw new Error("Hunk does not match line " + (next + 1));
			if(kind === " ") output.push(text);
			next++;
		}
		if(next - start !== Number(header[2])) throw new Error("Hunk length differs at line " + (start + 1));
	}
	output.push(...lines.slice(next));
	const patched = Buffer.from(output.join("\n"));
	if(sha256(patched) !== backport.after) throw new Error("Unexpected patched " + backport.path);
	return patched;
}

/**
 * The shared Wasm runtime provides Init, not the Lean compiler. Expand
 * L4YAML.Init's lemma synonym, omit documentation attributes, and leave
 * out the JSON codecs for optional dump settings. Keep proof bodies.
 *
 * @param name - Module at the pinned revision.
 * @param bytes - Original source bytes.
 */
function browserSource(name, bytes)
{
	let text = bytes.toString("utf8")
		.replace(/^import L4YAML\.(?:Init|Spec\.YamlSpec)\n/gmu, "")
		.replace(/^(@\[simp\] )?lemma /gmu, "$1theorem ")
		.replace(/^attribute \[yaml_spec [^\]]+\] .+$/gmu, "")
		.replace(/^@\[(inline,\s*)?yaml_spec [^\]]+\]/gmu, (_, inline) => inline ? "@[inline]" : "");
	if(name === "L4YAML.Output.Dump")
	{
		text = text.replace("import Lean.Data.Json\n", "").replace("open Lean L4YAML", "open L4YAML")
			.replaceAll(/, ToJson(?:, FromJson)?$/gmu, "")
			.replace(/\/-- Manual .+?instance for .+?DumpConfig[^]*?(?=\/-! ## Private Helpers)/u, "");
	}
	if(/^import Lean|^\s*(?:@\[.*)?yaml_spec /mu.test(text))
		throw new Error("Unrecognized compiler dependency in " + name);
	return Buffer.from(text);
}

const queue = new Set([entry]);
let bytes = 0;
for(const name of queue)
{
	const path = name.replaceAll(".", "/") + ".lean";
	const file = join(root, path);
	if(name !== entry)
	{
		const upstream = scannerProofs(name, source(path));
		const original = !oracle && path === backport.path ? applyBackport(upstream) : upstream;
		const body = mode === "--web" ? browserSource(name, original) : original;
		bytes += body.length;
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, body);
	}
	for(const match of readFileSync(file, "utf8").matchAll(/^import (L4YAML(?:\.\w+)+)$/gmu))
		queue.add(match[1]);
}
console.log(queue.size - 1, "upstream modules,", bytes, "bytes");
