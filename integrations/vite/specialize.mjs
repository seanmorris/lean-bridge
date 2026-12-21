/** @file Shrink the application copy only. Never edit installed package bytes. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Hash a bound asset.
 *
 * @param bytes Published bytes bound to a package or descriptor.
 */
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const wasm = bytes => new WebAssembly.Module(bytes);
const synthetic = new Set(["__memory_base", "__table_base"]);

/**
 * Read the generated descriptor as data, without evaluating package code.
 *
 * @param dir Installed component directory.
 */
export async function component(dir)
{
	const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
	const info = pkg.leanBridge;
	if(!["javascript-wasm-owned-v1", "javascript-wasm-sync-io-v1"].includes(info?.profile))
		throw Error("Unsupported Lean Bridge component profile: " + pkg.name);
	const text = await readFile(join(dir, "internal/descriptor.mjs"), "utf8");
	const match = /^export default Object\.freeze\(\{\s*\.\.\.(\{[\s\S]*\}),\s*sideModule: new URL\("\.\/(component(?:\.so)?\.wasm)", import\.meta\.url\)\s*\}\);\s*$/u.exec(text);
	if(!match) throw Error("Unknown descriptor format: " + pkg.name);
	const { id, buildHash, integrity } = JSON.parse(match[1]);
	const bytes = await readFile(join(dir, "internal", match[2]));
	if(!id || id !== info.component || !buildHash || buildHash !== info.componentIdentitySha256
		|| digest(bytes) !== integrity)
		throw Error("Component identity or integrity mismatch: " + pkg.name);
	return { id, buildHash, integrity, bytes, pkg };
}

/**
 * Retain the host API, linker's synthetic symbols, and the union of side imports.
 * Reject unknown import namespaces instead of silently guessing their meaning.
 *
 * @param main Compiled universal module.
 * @param sides Component binaries.
 */
export function unusedExports(main, sides)
{
	if(!sides.length) throw Error("Expected at least one component");
	const available = new Set(WebAssembly.Module.exports(main).map(item => item.name));
	const unused = new Set([...available].filter(name => /^(?:l_|lean_|initialize_)/u.test(name)));
	for(const bytes of sides)
	{
		for(const { module, name } of WebAssembly.Module.imports(wasm(bytes)))
		{
			if(module === "env" && synthetic.has(name)) continue;
			if(!["env", "GOT.mem", "GOT.func"].includes(module) || !available.has(name))
				throw Error("Unsupported runtime import " + module + "." + name);
			unused.delete(name);
		}
	}
	return unused;
}

/**
 * Strip only exact generated declarations and assignments. Fail closed on a
 * different Emscripten layout or a symbol referenced by the rest of the glue.
 *
 * @param source Original main.mjs.
 * @param unused Lean symbols with no component imports.
 */
export function trimGlue(source, unused)
{
	const start = "function assignWasmExports(wasmExports){";
	const end = "}var wasmImports=";
	const [head, body] = source.split(start);
	const offset = head.lastIndexOf("var ");
	if(!body || offset < 0 || !head.endsWith(";") || !body.includes(end)
		|| source.lastIndexOf(start) !== head.length || body.indexOf(end) !== body.lastIndexOf(end))
		throw Error("Unsupported Emscripten export layout");
	const [assignments, rest] = body.split(end);
	const declarations = head.slice(offset + 4, -1).split(",");
	const drop = new Set(Array.from(unused, name => "_" + name));
	const variables = declarations.filter(name => !drop.has(name));
	const removed = new Set();
	const kept = assignments.split(";").filter(line => {
		const name = line.split("=", 1)[0];
		if(!drop.has(name)) return true;
		const expected = name + '=Module["' + name + '"]=wasmExports["' + name.slice(1) + '"]';
		if(line !== expected && line !== expected + ".value") throw Error("Unexpected export: " + name);
		removed.add(name);
		return false;
	});
	const code = head.slice(0, offset) + "var " + variables.join(",") + ";" + start + kept.join(";") + end + rest;
	if(removed.size !== drop.size || declarations.length - variables.length !== drop.size
		|| code.match(/[A-Za-z_$][\w$]*/gu)?.some(token => drop.has(token) || unused.has(token)))
		throw Error("Cannot safely trim this runtime loader");
	return code;
}

/**
 * Preserve the dynamic linker metadata and validate every retained export.
 *
 * @param bytes Original main.wasm.
 * @param source Original main.mjs.
 * @param sides Exact application side modules.
 */
export async function specialize(bytes, source, sides)
{
	const main = wasm(bytes);
	const unused = unusedExports(main, sides);
	const glue = trimGlue(source, unused);
	const { default: binaryen } = await import("binaryen");
	const mod = binaryen.readBinary(bytes);
	let binary;
	try
	{
		mod.setFeatures(binaryen.Features.All);
		for(const name of unused) mod.removeExport(name);
		mod.runPasses(["remove-unused-module-elements"]);
		binary = mod.emitBinary();
	} finally
	{
		mod.dispose();
	}
	const result = wasm(binary);
	const dylink = module => WebAssembly.Module.customSections(module, "dylink.0")[0];
	const original = dylink(main);
	if(!original || !dylink(result) || !Buffer.from(original).equals(Buffer.from(dylink(result))))
		throw Error("Runtime linkage metadata changed");
	const exports = module => WebAssembly.Module.exports(module).map(e => e.name + ":" + e.kind).sort();
	const kept = exports(main).filter(entry => !unused.has(entry.split(":")[0]));
	if(JSON.stringify(kept) !== JSON.stringify(exports(result))) throw Error("Runtime exports changed unexpectedly");
	return { binary, glue };
}
