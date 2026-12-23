/** @file Produce verified npm handoffs for gallery components. */
import { buildCanonicalProject } from "../src/build/canonical-build.mjs";
import { mkdtemp, mkdir, copyFile, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { galleryName, verifyGalleryFiles } from "./package-record.mjs";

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
const { demos } = JSON.parse(await readFile("demos/manifest.json"));
const args = ["demos/package-bundle.mjs"];
const check = slug === "--check" || slug === "--check-isolated";
if(check || slug === "--plan" || slug === "--gallery")
{
	const errors = [];
	let runtime;
	for(const demo of demos)
	{
		try
		{
			if(!check)
			{
				const root = "demos/" + demo.slug + "/";
				const config = JSON.parse(await readFile(root + "lean-bridge.exports.json"));
				const name = galleryName(demo.slug, config);
				const example = await readFile(root + "example.mjs", "utf8");
				assert.ok(example.includes('from "' + name + '"'), "Example does not import " + name);
				const engine = config.ownedAggregates ? "component-build-engine" : "npm-effects-build-engine";
				const also = Object.keys(config.targets).filter(target => target !== "npm");
				const proposed = "@lean-bridge/" + demo.slug.slice(5);
				console.log(name, engine, name === proposed ? "" : "→ " + proposed,
					also.length ? "(also verify " + also.join(", ") + ")" : "");
				continue;
			}
			const { info, shared } = await verifyGalleryFiles("demos", "demos", demo.slug, {
				requireIsolated: slug === "--check-isolated"
			});
			runtime ??= shared;
			assert.deepEqual(shared, runtime, "Shared runtime differs");
			console.log(info.name, info.builderIdentity?.mode ?? "no builder record");
		}
		catch(error)
		{
			errors.push(demo.slug + ": " + error.message);
		}
	}
	if(errors.length) throw Error(errors.join("\n"));
}
if(slug === "--gallery")
{
	args.push("--specialize");
	for(const demo of demos)
	{
		execFileSync("bash", ["demos/" + demo.slug + "/build.sh"], { stdio: "inherit" });
		args.push(await handoff(demo.slug.slice(5)));
	}
}
else if(!check && slug !== "--plan")
{
	if(!demos.some(demo => demo.slug === "lean-" + slug)) throw Error("Expected a gallery demo name");
	args.push(await handoff(slug));
}
if(args.length > 1) execFileSync(process.execPath, args, { stdio: "inherit" });
