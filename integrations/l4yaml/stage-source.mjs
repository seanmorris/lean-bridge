/** @file Copy the exact parser and dumper source closure, without loading upstream Lake configuration. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { scannerProofs } from "./scanner-proofs.mjs";

const revision = "d5cf364dd623863b4c4ccae06bb6753e2c12df72";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const patches = [
	["750.patch", "34eed1f178117e39bf340507ff4720068dcda67d03f59611c89329ac48949308"]
	, ["753.patch", "cb07fbf128eddd2766f635923f2792216fec50e916dfc4a9305854565833acee"]
];

/**
 * Apply the two upstream diffs against the same base. Their hunks begin
 * 54 lines earlier in 0.7.0. No offset search or context fuzz is allowed.
 * Both add bindings at one position and edit the same block-key expression.
 *
 * @param original - Dump.lean at the pinned release.
 */
function applyDumperFixes(original)
{
	if(sha256(original) !== "cae8e3344b2892c0b1f03a929418034ad7104e97f162761ee26c90f2e2a8f5ce")
		throw new Error("Unexpected upstream Dump.lean");
	const lines = original.toString("utf8").split("\n");
	const result = lines.map(line => [line]);
	for(const [file, digest] of patches)
	{
		const patch = readFileSync(join(import.meta.dirname, file), "utf8");
		if(sha256(patch) !== digest) throw new Error("Unexpected upstream diff " + file);
		let index;
		for(const line of patch.trimEnd().split("\n").slice(4))
		{
			const hunk = /^@@ -(\d+),/u.exec(line);
			if(hunk)
			{
				index = Number(hunk[1]) - 54 - 1;
				continue;
			}
			const text = line.slice(1);
			if(line.startsWith("+"))
			{
				const output = result[index - 1];
				if(output.length && text === lines[index - 1] + " ++ keyGap")
					output[0] += " ++ keyGap"; // #750 already selected keyCtx here.
				else output.push(text);
				continue;
			}
			if(!/^[ -]/u.test(line) || lines[index] !== text)
				throw new Error(file + " does not match line " + (index + 1));
			if(line.startsWith("-") && result[index][0] === text) result[index].pop();
			index++;
		}
	}
	const bytes = Buffer.from(result.flat().join("\n"));
	if(sha256(bytes) !== "09ec202751e3d91325909ad875d891f15472d65c0c13088d7e188d9e920587ed")
		throw new Error("Unexpected combined Dump.lean");
	return bytes;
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
		.replace(/^(?:public )?(?:meta )?import L4YAML\.(?:Init|Spec\.YamlSpec)\n/gmu, "")
		.replace(/^(@\[c?simp\] )?lemma /gmu, "$1theorem ")
		.replace(/^attribute \[yaml_spec [^\]]+\] .+$/gmu, "")
		.replace(/^@\[(inline,\s*)?yaml_spec [^\]]+\]/gmu, (_, inline) => inline ? "@[inline]" : "");
	if(name === "L4YAML.Output.Dump")
	{
		text = text.replace("public import Lean.Data.Json\n", "").replace("open Lean L4YAML", "open L4YAML")
			.replaceAll(/, ToJson(?:, FromJson)?$/gmu, "")
			.replace(/\/-- Manual .+?instance for .+?DumpConfig[^]*?(?=\/-! ## Private Helpers)/u, "");
	}
	if(name === "L4YAML.Parser.AnchorIndex")
	{
		const marker = "/-! ## `resolveAliases` over an abstract lookup -/";
		const parts = text.split(marker);
		if(parts.length !== 2) throw new Error("Unexpected anchor index");
		const browser = readFileSync(join(import.meta.dirname, "BrowserIndexes.lean"), "utf8");
		text = text.slice(0, text.indexOf("public import Std.")) + "public import L4YAML.Spec.Types\n"
			+ "@[expose] public section Blanket\n" + browser + "\n" + marker + parts[1];
	}
	// Compile the closure as ordinary imports so initialization uses the
	// shared runtime's initialize_Init entry point.
	text = text.replace(/^module\n/gmu, "").replace(/^public (?:meta )?import /gmu, "import ")
		.replace(/^@\[expose\] public section Blanket$/gmu, "section Blanket");
	if(/^(?:public )?(?:meta )?import (?:Lean|Std)\b|^\s*(?:@\[.*)?yaml_spec /mu.test(text))
		throw new Error("Unrecognized compiler dependency in " + name);
	return Buffer.from(text);
}

/**
 * Stage the indexed pilot, its comparison tree, or the stream demo.
 *
 * @param checkout - Git checkout containing the pinned upstream objects.
 * @param destination - New directory for the standalone Lake project.
 * @param mode - Optional browser or comparison mode.
 * @param wrapper - Directory of the demo wrapper, if staging the demo.
 */
export function stage(checkout, destination, mode, wrapper = import.meta.dirname)
{
	if(!checkout || !destination) throw new TypeError("Use: stage.mjs L4YAML_CHECKOUT NEW_DIRECTORY [--oracle|--web]");
	const demo = wrapper !== import.meta.dirname;
	const root = resolve(destination);
	const source = path => execFileSync("git", ["-C", checkout, "show", revision + ":" + path]);
	const oracle = mode === "--oracle";
	if(mode && !oracle && mode !== "--web") throw new TypeError("Use --oracle or --web");
	if(oracle && demo) throw new TypeError("The demo uses its own native reference");
	mkdirSync(root);
	const entry = demo ? "Yaml" : oracle ? "Oracle" : "Pilot";
	for(const file of oracle ? ["Oracle.lean", "lakefile.toml"] : [entry + ".lean", "lean-bridge.exports.json", "lakefile.toml"])
		copyFileSync(join(wrapper, file), join(root, file));
	copyFileSync(join(import.meta.dirname, "../../lean-toolchain"), join(root, "lean-toolchain"));
	if(!demo && mode === "--web")
	{
		const path = join(root, "lean-bridge.exports.json");
		const config = JSON.parse(readFileSync(path, "utf8"));
		config.targets = { npm: { name: "@lean-bridge/l4yaml", version: "0.1.0" } };
		writeFileSync(path, JSON.stringify(config));
	}
	writeFileSync(join(root, "LICENSE"), source("LICENSE"));

	const queue = new Set([entry]);
	let bytes = 0;
	for(const name of queue)
	{
		const path = name.replaceAll(".", "/") + ".lean";
		const file = join(root, path);
		if(name !== entry)
		{
			const upstream = scannerProofs(name, source(path));
			const original = !oracle && name === "L4YAML.Output.Dump" ? applyDumperFixes(upstream) : upstream;
			const body = mode === "--web" ? browserSource(name, original) : original;
			bytes += body.length;
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, body);
		}
		for(const match of readFileSync(file, "utf8").matchAll(/^(?:(?:public|private|meta) )*import (?:all )?(L4YAML(?:\.\w+)+)$/gmu))
			queue.add(match[1]);
	}
	console.log(queue.size - 1, "upstream modules,", bytes, "bytes");
}
