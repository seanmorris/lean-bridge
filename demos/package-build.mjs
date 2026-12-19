/** @file Produce verified npm handoffs for gallery components. */
import { buildCanonicalProject } from "../src/build/canonical-build.mjs";
import { mkdtemp, mkdir, copyFile, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const slug = process.argv[2];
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
execFileSync(process.execPath, ["demos/package-bundle.mjs", work], { stdio: "inherit" });
