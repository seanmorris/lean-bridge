/** @file Isolated build branch only: produce installed evidence and the two ordinary runtime guides. */
import { execFileSync } from "node:child_process";
import { mkdir, copyFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { buildCanonicalProject } from "../src/build/canonical-build.mjs";

const slug = process.argv[2];
const guide = slug === "yaml" || slug === "l4yaml";
const js = resolve("build/gallery/handoffs/" + slug);
const work = resolve("build/gallery/project-" + slug);
const root = work + "/source";
const output = work + "/release";
const runtime = resolve(guide ? "build/lean-link-spike/lazy" : "build/gallery/runtime");
const node = (...args) => execFileSync(process.execPath, args, { stdio: "inherit" });
await mkdir(work, { recursive: true });
if(slug === "yaml") node("demos/lean-yaml/stage.mjs", process.env.YAML_UPSTREAM, root);
else if(slug === "l4yaml") node("integrations/l4yaml/stage.mjs", process.env.YAML_UPSTREAM, root, "--web");
else
{
	await mkdir(root);
	const source = guide ? "site-smgen/constraints" : js + "/source";
	for(const file of ["lean-bridge.exports.json", "lean-toolchain", "lakefile.toml", slug[0].toUpperCase() + slug.slice(1) + ".lean"])
		await copyFile(source + "/" + file, root + "/" + file);
}
await buildCanonicalProject({
	projectRoot: root
	, outputRoot: output
	, engineRoot: process.env.GALLERY_ENGINE_ROOT
	, environment: { ...process.env, LEAN_BRIDGE_RUNTIME_ROOT: runtime }
	, targets: guide ? ["npm"] : slug === "discount" ? ["php-native", "pypi"] : ["pypi"]
});
if(guide)
{
	if(!(await readdir(output + "/packages/npm").catch(error => {
		if(error.code !== "ENOENT") throw error;
		return [];
	})).includes("package-set-receipt.json"))
		node("scripts/build-component-npm-package.mjs", "--bundle", output + "/bundle", "--runtime", runtime, "--output", output + "/packages/npm");
	if(slug === "yaml") node("demos/lean-yaml/bundle.mjs", work);
	else node("demos/package-bundle.mjs", "--" + slug, work);
}
else
{
	node("demos/lean-" + slug + "/check-installed.mjs", js, work);
	const installed = (await readdir(work)).filter(file => file.startsWith("installed-"));
	if(installed.length !== 1) throw Error("Expected one installation");
	await copyFile(work + "/" + installed[0] + "/installed.json", "demos/lean-" + slug + "/installed.json");
}
