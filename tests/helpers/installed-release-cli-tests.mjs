/**
 * Inspect the actual author archive separately from the frozen consumer evidence.
 * A module shipped in npm can still be missing from a filtered Nix engine.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import test from "node:test";
import { buildCliNpmPackage } from "../../src/release/cli-npm-package.mjs";
import { readClosedPackageTarGz } from "./closed-package-tar.mjs";
import { moduleSpecifiers } from "./module-closure.mjs";
import { sha256 } from "./source-history-digest.mjs";

const checkEngine = (files, paths) => {
	const missing = [];
	for(const path of paths)
	{
		if(!files.has(path)) missing.push("archive omits " + path);
		else if(path.endsWith(".mjs"))
		{
			for(const specifier of moduleSpecifiers(files.get(path).toString(), path, true))
			{
				const dependency = posix.join(posix.dirname(path), specifier);
				if(!paths.has(dependency)) missing.push(path + " needs " + dependency);
			}
		}
	}
	assert.deepEqual(missing, []);
};

test("engine validation distinguishes an omitted archive member from a filtered import or asset", () => {
	const module = "src/release/entry.mjs", sdk = "src/release/linux-sdk-layout.mjs";
	const asset = "src/release/template.h";
	const files = new Map([
		[module, Buffer.from('import "./linux-sdk-layout.mjs"; new URL("template.h", import.meta.url);')]
		, [sdk, Buffer.alloc(0)]
		, [asset, Buffer.alloc(0)]
	]);
	const complete = new Set(files.keys());
	checkEngine(files, complete);
	for(const omitted of [sdk, asset])
	{
		const filtered = new Set(complete), truncated = new Map(files);
		filtered.delete(omitted);
		truncated.delete(omitted);
		assert.throws(() => checkEngine(files, filtered), { actual: [module + " needs " + omitted] });
		assert.throws(() => checkEngine(truncated, complete), { actual: ["archive omits " + omitted] });
	}
});

test("the packed CLI supplies every filtered Nix engine and its literal assets", async t => {
	const scratch = await mkdtemp(join(tmpdir(), "installed-release-cli-"));
	t.after(() => rm(scratch, { recursive: true, force: true }));
	const { archive, report } = await buildCliNpmPackage({ outputRoot: join(scratch, "pack") });
	const bytes = await readFile(archive);
	assert.equal(sha256(bytes), report.archive.sha256);
	const config = JSON.parse(await readFile("config/cli-package.v1.json"));
	const files = readClosedPackageTarGz(bytes, { root: "package", epoch: config.sourceDateEpoch });
	for(const path of config.files)
	{
		assert.ok(files.has(path), path);
		assert.equal(sha256(files.get(path)), sha256(await readFile(path)), path);
	}
	const boundary = name => JSON.parse(files.get("nix/" + name + "-source-boundary.json"));
	const core = boundary("core"), component = boundary("component-engine");
	const perl = boundary("perl-engine");
	const corePaths = new Set(core.includedFiles);
	for(const directory of core.includedDirectoryPrefixes)
	{
		const members = config.files.filter(path => path.startsWith(directory + "/"));
		assert.ok(members.length, directory);
		for(const path of members) corePaths.add(path);
	}
	// Match the core, combined component and standalone Perl filters in flake.nix.
	checkEngine(files, corePaths);
	checkEngine(files, new Set([...corePaths, ...component.includedFiles, ...component.identityFiles]));
	checkEngine(files, new Set(perl.includedFiles));
});
