/** @file Typecheck the exact gallery sources and inspect the kernel dependencies. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
const slug = process.argv[2];
const cwd = resolve("demos/" + slug);
const demo = JSON.parse(readFileSync("demos/manifest.json")).demos.find((d) => d.slug === slug);
const work = resolve("build/gallery/proofs/" + slug);
mkdirSync(work, { recursive: true });
const env = { ...process.env, LEAN_PATH: work };
const namespace = demo.module;
const sourceFiles = {};
for(const mod of [namespace, "Proof"])
{
	const file = mod + ".lean";
	const bytes = readFileSync(cwd + "/" + file);
	if(/\b(?:sorry|admit|axiom|unsafe)\b/u.test(bytes)) throw Error(file);
	sourceFiles[file] = { bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
	execFileSync("lean", ["-o", work + "/" + mod + ".olean", file], { cwd, env, stdio: "inherit" });
}
const input = "import Proof\n" + demo.theorems.map((t) => "#print axioms " + namespace + "." + t).join("\n");
const output = execFileSync("lean", ["--stdin"], { cwd, env, input, encoding: "utf8" });
for(const line of output.split("\n").filter(Boolean))
{
	if(
		!/does not depend on any axioms|depends on axioms: \[(?:propext|Classical.choice|Quot.sound|, )+\]/.test(
			line,
		)
	)
		throw Error(line);
}
const receipt = {
	schemaVersion: 1
	, checker:
		"Lean "
		+ readFileSync(cwd + "/lean-toolchain", "utf8")
			.trim()
			.split(":")[1]
	, assurance: demo.guarantee
	, sourceFiles
	, theorems: demo.theorems
};
writeFileSync(cwd + "/runtime/proof-audit.json", JSON.stringify(receipt, null, 2) + "\n");
