/**
 * @file Stage the demo's Lean project: the wrapper and the L4YAML modules it imports, read from Git objects at
 * the pinned commit and adapted for the browser runtime. A copy of integrations/l4yaml/stage.mjs with this
 * folder's wrapper as the entry. The carried dumper patch is read from that folder, not duplicated.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const revision = "122064d0c853be8d6c2f4cd255c6fcd67acc4ae8";
const [checkout, destination] = process.argv.slice(2);
const root = resolve(destination);
const source = path => execFileSync("git", ["-C", checkout, "show", revision + ":" + path]);
mkdirSync(root);
if(!checkout || !destination) throw new TypeError("Use: stage.mjs L4YAML_CHECKOUT NEW_DIRECTORY");
const entry = "Yaml";
for(const file of ["Yaml.lean", "lean-bridge.exports.json", "lakefile.toml"])
	copyFileSync(join(import.meta.dirname, file), join(root, file));
copyFileSync(join(import.meta.dirname, "../../lean-toolchain"), join(root, "lean-toolchain"));
writeFileSync(join(root, "LICENSE"), source("LICENSE"));

// The package carries two dumper fixes that the pinned release predates.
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
	const patch = readFileSync(join(import.meta.dirname, "../../integrations/l4yaml", backport.patch), "utf8").split("\n");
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

const tenToThe = `/-- Ten to an integer power without C's pow. A power up to 22 is exact, so its reciprocal is
    the nearest double. Past 400 the result is already infinite or zero. -/
def tenToThe (e : Int) : Float :=
  match e with
  | .ofNat n => if n > 400 then 1.0 / 0.0 else up n
  | .negSucc n =>
    if n ≥ 400 then 0.0
    else if n < 308 then 1.0 / up (n + 1)
    else 1.0 / up 308 / up (n + 1 - 308)
where
  up : Nat → Float
    | 0 => 1.0
    | n + 1 => up n * 10.0

`;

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
	if(name === "L4YAML.Schema.Schema")
	{
		// Float.pow calls C's pow, which the component audit does not let a package import.
		// Scale by ten with multiplication and division instead. See the README for where the results differ.
		const scaling = "signedMantissa * (Float.pow 10.0 (Float.ofInt exp))";
		const anchor = "/-- Parse a float from a string.";
		if(text.split(scaling).length !== 2 || text.split(anchor).length !== 2) throw new Error("Unexpected float scaling in " + name);
		text = text.replace(scaling, "signedMantissa * tenToThe exp").replace(anchor, tenToThe + anchor);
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
		const upstream = source(path);
		const original = path === backport.path ? applyBackport(upstream) : upstream;
		const body = browserSource(name, original);
		bytes += body.length;
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, body);
	}
	for(const match of readFileSync(file, "utf8").matchAll(/^import (L4YAML(?:\.\w+)+)$/gmu))
		queue.add(match[1]);
}
console.log(queue.size - 1, "upstream modules,", bytes, "bytes");
