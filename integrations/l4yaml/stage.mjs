/** @file Copy the exact parser and dumper source closure, without loading upstream Lake configuration. */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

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
		const original = source(path);
		const body = mode === "--web" ? browserSource(name, original) : original;
		bytes += body.length;
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, body);
	}
	for(const match of readFileSync(file, "utf8").matchAll(/^import (L4YAML(?:\.\w+)+)$/gmu))
		queue.add(match[1]);
}
console.log(queue.size - 1, "upstream modules,", bytes, "bytes");
