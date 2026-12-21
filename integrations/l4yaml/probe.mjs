/** @file Probe the unwrapped upstream FFI type using the existing Lean interfaces. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createMetadataRequest, identifyLeanInterface } from "../../src/analyze/elaborated-metadata.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const root = resolve(process.argv[2]);
const config = JSON.parse(readFileSync(new URL("direct.json", import.meta.url)));
const extractor = resolve("src/analyze/NativeExports.lean");
const modules = [];
for(const path of readdirSync(join(root, "L4YAML"), { recursive: true }).sort())
{
	if(!path.endsWith(".lean")) continue;
	const sourcePath = "L4YAML/" + path;
	const olean = join(root, ".lake/build/lib/lean", sourcePath.replace(/\.lean$/u, ".olean"));
	modules.push({
		name: sourcePath.slice(0, -5).replaceAll("/", "."), sourcePath
		, sourceSha256: sha256(readFileSync(join(root, sourcePath)))
		, interfaceSha256: (await identifyLeanInterface(olean)).interfaceSha256
	});
}
const request = createMetadataRequest({
	profile: "native-library-v1", modules: modules.map(m => m.name)
	, exportModules: config.modules, exports: config.exports
	, resources: [], arities: []
}, { toolchain: readFileSync(join(root, "lean-toolchain"), "utf8").trim(), modules, extractorSha256: sha256(readFileSync(extractor)) });
const file = join(mkdtempSync(join(root, "probe-")), "request.json");
writeFileSync(file, JSON.stringify(request));
const data = JSON.parse(execFileSync("lake", ["env", "lean", "--run", extractor, "--metadata", file], {
	cwd: root, maxBuffer: 32 * 1024 ** 2
}));
console.log(JSON.stringify(data.diagnostics));
