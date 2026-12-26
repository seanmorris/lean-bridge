/** @file Rebuild two release directories from identical author inputs and test their packages. */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, copyFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildCanonicalProject } from "../../src/build/canonical-build.mjs";

const demo = import.meta.dirname;
const root = resolve(demo, "../..");
execFileSync("bash", [join(demo, "build.sh"), "--proof-only"], { cwd: root, stdio: "inherit" });
const parents = [];
for(const targets of [["npm"], ["php-native", "pypi"]])
{
	const parent = await mkdtemp(join(root, "build/gallery/discount-"));
	parents.push(parent);
	console.log(targets.join(", "), parent);
	const projectRoot = join(parent, "source");
	await mkdir(projectRoot);
	for(const file of ["lean-bridge.exports.json", "lean-toolchain", "lakefile.toml", "Discount.lean"])
		await copyFile(join(demo, file), join(projectRoot, file));
	await buildCanonicalProject({
		projectRoot, targets, outputRoot: join(parent, "release")
		, environment: { ...process.env, LEAN_BRIDGE_RUNTIME_ROOT: join(root, "build/gallery/runtime") }
	});
}
execFileSync(process.execPath, [join(demo, "check-installed.mjs"), ...parents], { stdio: "inherit" });
