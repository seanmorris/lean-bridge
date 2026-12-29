/** @file Differential checks for the pinned dlsym implementation without a Wasm table. */
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { deferLookup, stageLookup } from "../../src/build/emscripten-lookup.mjs";

const original = await readFile(process.argv[2], "utf8");
const patched = deferLookup(original);
assert.throws(() => deferLookup(original + "\n"), /Unrecognized/u);
assert.throws(() => deferLookup(patched), /Unrecognized/u);

// Exercise the private copy with read-only inputs and an aliased path.
const root = await mkdtemp(join(tmpdir(), "lookup-check-"));
const sdk = join(root, "sdk"), library = "src/lib/libdylink.js";
const staged = join(root, "compiler");
const directories = [sdk, join(sdk, "src"), join(sdk, "src/lib"), join(sdk, "cache")];
try
{
	for(const dir of directories) await mkdir(dir);
	await symlink(sdk, join(root, "alias"));
	await writeFile(join(sdk, library), original + "\n");
	await assert.rejects(stageLookup(sdk, staged), /Unrecognized/u);
	await writeFile(join(sdk, library), original, "utf8");
	await chmod(join(sdk, library), 0o444);
	for(const dir of directories) await chmod(dir, 0o555);
	await assert.rejects(stageLookup(sdk, join(root, "alias", "copy")), /outside/u);
	await stageLookup(sdk, staged);
	await assert.rejects(stageLookup(sdk, staged), { code: "EEXIST" });
	await writeFile(join(staged, "cache", "private"), "ok");
	assert.equal(await readFile(join(sdk, library), "utf8"), original);
	assert.equal(await readFile(join(staged, library), "utf8"), patched);
}
finally
{
	for(const dir of directories) await chmod(dir, 0o755);
	await rm(root, { recursive: true, force: true });
}

// Isolate the digest-checked loader's own implementation. Exercise all four
// combinations of the two compile-time features that change symbol selection.
const compile = (source, bigint, asyncify, imports) => {
	const body = source.split("  _dlsym_js: ")[1].split("\n  },")[0] + "\n  }";
	const expanded = body.replace(/^#if (\S+)\n([\s\S]*?)^#endif$/gmu, (whole, condition, code) => {
		assert.ok(["!WASM_BIGINT", "ASYNCIFY", "ASSERTIONS", "DYLINK_DEBUG"].includes(condition));
		return (condition === "!WASM_BIGINT" && !bigint) || (condition === "ASYNCIFY" && asyncify) ? code : "";
	}).replace("{{{ makeSetValue('symbolIndex', 0, 'newSymIndex', '*') }}}", "symbolIndex.push(newSymIndex)");
	return runInNewContext("(" + expanded + ")", imports);
};

const trial = (source, bigint, asyncify) => {
	const table = new Map(), indices = [], errors = [], results = [];
	let enumerations = 0;
	const wrapper = Object.assign(() => 1, { orig: () => 2, sig: "i" });
	const raw = Object.assign(() => 3, { sig: "i" });
	const exports = Object.assign(Object.create({ inherited: wrapper }), {
		f: wrapper, "orig$f": raw, slot: 7, stub: { stub: true }
	});
	Object.defineProperty(exports, "hidden", { value: wrapper });
	const names = new Proxy(exports, { ownKeys: target => { ++enumerations; return Reflect.ownKeys(target); } });
	const lookup = compile(source, bigint, asyncify, {
		LDSO: { loadedLibsByHandle: [{ name: "test", exports: names }] }
		, UTF8ToString: value => value
		, dlSetError: message => errors.push(message)
		, getFunctionAddress: value => table.get(value)
		, addFunction: value => {
			// Change enumeration order during registration. Catchup must use
			// the index from immediately before insertion.
			exports[0] = 5;
			table.set(value, 1 + table.size);
			return table.size;
		}
	});
	for(const key of ["missing", "hidden", "inherited", "stub", "slot", "f", "f"])
		results.push(lookup(0, key, indices));
	delete exports.f;
	results.push(lookup(0, "f", indices));
	exports.f = () => 4;
	delete exports["orig$f"];
	results.push(lookup(0, "f", indices));
	assert.deepEqual(results, [0, 0, 0, 0, 7, 1, 1, 0, 2]);
	assert.deepEqual(indices, [bigint ? 0 : 1, 3]);
	assert.equal(errors.length, 5);
	assert.equal(table.get(!bigint ? raw : asyncify ? wrapper.orig : wrapper), 1);
	if(source === patched) assert.equal(enumerations, 2);
	return { indices, results, errors };
};
for(const bigint of [false, true])
	for(const asyncify of [false, true])
		assert.deepEqual(trial(patched, bigint, asyncify), trial(original, bigint, asyncify));
console.log("Pinned dynamic lookup differential checks passed");
