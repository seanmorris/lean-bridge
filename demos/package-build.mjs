/** @file Produce verified npm handoffs for gallery components. */
import { buildCanonicalProject } from "../src/build/canonical-build.mjs";
import { mkdir, copyFile, readFile } from "node:fs/promises";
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
	const work = resolve("build/gallery/handoffs/" + slug);
	await mkdir(work, { recursive: true });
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
	const { builder } = await buildCanonicalProject({
		projectRoot
		, outputRoot
		, environment
		, targets: ["npm"]
		, engineRoot: process.env.GALLERY_ENGINE_ROOT
	});
	if(builder?.identity?.mode !== "isolated" || builder?.run?.transport !== "nix")
		throw Error("Missing isolated Nix builder for " + slug);
	console.log(slug, builder.routes, builder.run.transport);
	return work;
}

const slug = process.argv[2];
await checkGalleryRuntime("build/gallery/runtime");
const args = ["demos/package-bundle.mjs"];
if(slug === "--gallery")
{
	const { demos } = JSON.parse(await readFile("demos/manifest.json"));
	args.push("--specialize");
	const failures = [];
	const slugs = demos.map(demo => demo.slug.slice(5));
	const first = ["token-bucket", "discount", "policy", "dijkstra", "backoff"];
	for(const name of [...first, ...slugs.filter(name => !first.includes(name))])
	{
		console.log("::group::" + name);
		try
		{ args.push(name === "token-bucket" ? await handoff(name) : resolve("build/gallery/handoffs/" + name)); }
		catch(error)
		{
			failures.push(name);
			console.error(error);
		}
		finally
		{ console.log("::endgroup::"); }
	}
	if(failures.length) throw Error("Failed packages: " + failures.join(", "));
}
else args.push(await handoff(slug));
execFileSync(process.execPath, args, { stdio: "inherit" });
