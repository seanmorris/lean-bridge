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
const entry = oracle ? "Oracle" : "Pilot";
for(const file of oracle ? ["Oracle.lean", "lakefile.toml"] : ["Pilot.lean", "lean-bridge.exports.json", "lakefile.toml"])
	copyFileSync(join(import.meta.dirname, file), join(root, file));
copyFileSync(join(import.meta.dirname, "../../lean-toolchain"), join(root, "lean-toolchain"));
writeFileSync(join(root, "LICENSE"), source("LICENSE"));
const queue = new Set([entry]);
let bytes = 0;
for(const name of queue)
{
	const path = name.replaceAll(".", "/") + ".lean";
	const file = join(root, path);
	if(name !== entry)
	{
		const body = source(path);
		bytes += body.length;
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, body);
	}
	for(const match of readFileSync(file, "utf8").matchAll(/^import (L4YAML(?:\.\w+)+)$/gmu))
		queue.add(match[1]);
}
console.log(queue.size - 1, "upstream modules,", bytes, "bytes");
