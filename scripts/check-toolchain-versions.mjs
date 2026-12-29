/** @file Compare workflow selectors and locked compilers, then verify the generated reference. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const read = path => readFileSync(path, "utf8");
const { nixpkgs, tools } = JSON.parse(read("config/toolchain-versions.json"));
assert.equal(nixpkgs, JSON.parse(read("flake.lock")).nodes.nixpkgs.locked.rev);
const flake = read("flake.nix");
const nixTools = ["jdk22_headless", "dotnet-sdk_8", "maven", "ruby_3_3", "nodejs_22", "python3", "gcc", "php82", "composer", "perl", "gmp"];
const engine = Object.fromEntries(nixTools.map(key => [key, tools[key].engine]));
if(process.argv.includes("--nix"))
{
	const actual = execFileSync("nix", [
		"--extra-experimental-features", "nix-command flakes"
		, "eval", "--impure", "--json", "--file", "scripts/toolchain-versions.nix"
	], { encoding: "utf8" });
	assert.deepEqual(JSON.parse(actual), engine, "Engine selections differ from the evaluated flake");
}

const workflowTools = { java: "jdk22_headless", dotnet: "dotnet-sdk_8", ruby: "ruby_3_3", node: "nodejs_22", python: "python3" };
const observed = new Map(Object.values(workflowTools).map(key => [key, new Set()]));
const workflows = ".github/workflows";
const files = readdirSync(workflows).filter(file => /\.ya?ml$/u.test(file));
for(const file of files)
{
	const text = read(join(workflows, file));
	const lines = text.split("\n");
	for(const [i, line] of lines.entries())
	{
		if(/^\s+node-version-file:/u.test(line))
		{
			assert.equal(line.trim(), "node-version-file: config/npm-packing.node-version", file);
			assert.match(read("config/npm-packing.node-version").trim(), /^\d+\.\d+\.\d+$/u);
			continue;
		}
		const field = line.match(/^\s+(java|ruby|dotnet|python|node)-version:\s*(.+)$/u);
		if(!field) continue;
		const versions = observed.get(workflowTools[field[1]]);
		let selector = field[2].trim();
		if(selector === "${{ env.NODE_VERSION }}")
			selector = text.match(/^\s*NODE_VERSION:\s*(.+)$/mu)?.[1] ?? "";
		if(field[1] === "node" || field[1] === "python")
			assert.match(selector, /^(["']?)\d+\.\d+\.\d+\1$/u, "Expected an exact host patch in " + file + " " + line);
		if(selector === "|")
		{
			selector = "";
			for(let j = i + 1; /^\s+\d[\d.]*\s*$/u.test(lines[j]); j++) selector += " " + lines[j].trim();
		}
		const values = selector.match(/\b\d+(?:\.(?:\d+|x))*\b/gu);
		assert.ok(values?.length, "Unrecognized toolchain selector in " + file + " " + line);
		for(const value of values) versions.add(value);
	}
}
for(const [key, values] of observed)
	assert.deepEqual([...values].sort(), tools[key].host.toSorted(), key + " host selectors changed");

const version = (file, pattern) => {
	const match = read(file).match(pattern);
	assert.ok(match, "Missing version in " + file);
	return match[1];
};
const paired = (key, host, locked) => {
	assert.deepEqual(tools[key].host, [host], key + " host version");
	assert.equal(tools[key].engine, locked, key + " engine version");
};
const bootstrap = "scripts/bootstrap-toolchains.sh", wasm = "nix/wasm-toolchain.nix";
const downloads = "scripts/download-pinned-release-asset.sh";
paired("lean", version("lean-toolchain", /lean4:v([\d.]+)/u), version(wasm, /leanVersion = "([\d.]+)"/u));
paired("emsdk", version(bootstrap, /^EMSDK_VERSION=([\d.]+)/mu), version(wasm, /emscriptenVersion = "([\d.]+)"/u));
paired("phpWasm", version("scripts/bootstrap-php-wasm-ci.sh", /^LEAN_BRIDGE_EMSDK_VERSION=([\d.]+)/mu),
	version("nix/php-wasm-toolchain.nix", /emscriptenVersion = "([\d.]+)"/u));
paired("wasmTools", version(bootstrap, /^WASM_TOOLS_VERSION=([\d.]+)/mu), version("flake.nix", /wasmTools = [^]*?version = "([\d.]+)"/u));
paired("wasmtime", version(downloads, /wasmtime-v([\d.]+)-x86/u), version("flake.nix", /wasmtime-v([\d.]+)-x86/u));
paired("kotlin", version(downloads, /kotlin-compiler-([\d.]+)\.zip/u), version("flake.nix", /kotlinCompiler = [^]*?version = "([\d.]+)"/u));
paired("rust", version(".github/actions/consumer-toolchains/action.yml", /toolchains\/rust-([\d.]+)/u),
	version("flake.nix", /rust-([\d.]+)-x86/u));
assert.ok(tools.nodejs_22.host.includes(read("config/npm-packing.node-version").trim()));
assert.ok(tools.maven.host.includes(version("scripts/install-ci-apt.sh", /Apache Maven ([\d.]+)/u)));
for(const v of tools.perl.host) assert.ok(read("scripts/run-reviewed-subtype-host-ci.sh").includes("perl-" + v + "-"));
for(const key of nixTools) assert.ok(flake.includes(key === "gcc" ? "stdenv.cc" : key), key);

const rows = [
	"# Engine and CI host toolchains", ""
	, "Generated from `config/toolchain-versions.json` using `node scripts/check-toolchain-versions.mjs --write`."
	, ""
	, "The engine uses nixpkgs `" + nixpkgs + "` and hashed compiler downloads. The host column shows selectors. A major or minor selector, apt or runner permits drift."
	, ""
	, "| Tool | Engine | Host | Reason for differences |"
	, "| --- | --- | --- | --- |"
];
for(const { name, engine: locked, host, reason } of Object.values(tools))
{
	if(host.length !== 1 || host[0] !== locked) assert.ok(reason?.trim(), "Undeclared difference for " + name);
	rows.push("| " + [name, locked, host.join(", "), reason ?? "Same version"].join(" | ") + " |");
}
const output = rows.join("\n") + "\n", reference = "docs/contributing/toolchain-versions.md";
if(process.argv.includes("--write")) writeFileSync(reference, output);
else assert.equal(read(reference), output, "Regenerate the toolchain reference");
