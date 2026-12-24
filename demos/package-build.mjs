/** @file Produce verified npm handoffs for gallery components. */
import { buildCanonicalProject } from "../src/build/canonical-build.mjs";
import { mkdtemp, mkdir, copyFile, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { checkGalleryRuntime } from "./gallery-runtime.mjs";

/**
 * Build one unmodified author project in a private directory.
 *
 * @param slug Gallery package without the lean- prefix.
 */
async function handoff(slug)
{
	const source = resolve("demos/lean-" + slug);
	await mkdir("build/gallery", { recursive: true });
	const work = await mkdtemp(resolve("build/gallery/" + slug + "-"));
	console.log(work);
	const outputRoot = work + "/release";
	const projectRoot = work + "/source";
	await mkdir(projectRoot);
	const config = JSON.parse(await readFile(source + "/lean-bridge.exports.json"));
	for(const file of [
		"lean-bridge.exports.json"
		, "lean-toolchain"
		, "lakefile.toml"
		, ...config.modules.map(name => {
			if(!/^[A-Za-z][A-Za-z0-9_]*$/u.test(name)) throw Error("Expected a local gallery module");
			return name + ".lean";
		})
	])
		await copyFile(source + "/" + file, projectRoot + "/" + file);
	const environment = { ...process.env, LEAN_BRIDGE_RUNTIME_ROOT: resolve("build/gallery/runtime") };
	await buildCanonicalProject({ projectRoot, outputRoot, environment, targets: ["npm"] });
	return work;
}

const slug = process.argv[2];
await checkGalleryRuntime("build/gallery/runtime");
const args = ["demos/package-bundle.mjs"];
if(slug === "--gallery")
{
	const { demos } = JSON.parse(await readFile("demos/manifest.json"));
	args.push("--specialize");
	for(const demo of demos)
	{
		execFileSync("bash", ["demos/" + demo.slug + "/build.sh"], { stdio: "inherit" });
		args.push(await handoff(demo.slug.slice(5)));
	}
}
else args.push(await handoff(slug));
execFileSync(process.execPath, args, { stdio: "inherit" });
