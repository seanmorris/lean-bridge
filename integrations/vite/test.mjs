/** @file Verify the closed-set runtime and the production Vite boundary. */
import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import binaryen from "binaryen";
import { build } from "vite";
import { component, trimGlue, unusedExports } from "./specialize.mjs";
import { planRuntime, specializeLean } from "./index.mjs";

const assemble = text => {
	const mod = binaryen.parseText("(module " + text + ")");
	try
	{
		return mod.emitBinary();
	} finally
	{
		mod.dispose();
	}
};

test("keep the union of direct and indirect imports, and preserve non-Lean exports", () => {
	const main = new WebAssembly.Module(assemble(`
		(func (export "l_a")) (func (export "lean_b")) (func (export "initialize_c"))
		(func (export "bridge_api")) (func (export "l_unused"))`));
	const one = assemble('(import "env" "l_a" (func))');
	const two = assemble('(import "GOT.func" "lean_b" (global (mut i32))) (import "GOT.mem" "initialize_c" (global (mut i32)))');
	assert.deepEqual([...unusedExports(main, [one, two])], ["l_unused"]);
	assert.throws(() => unusedExports(main, []), /at least one/u);
	for(const target of ['"env" "missing"', '"unknown" "l_a"'])
		assert.throws(() => unusedExports(main, [assemble("(import " + target + " (func))")]), /Unsupported/u);
});

test("loader rewriting rejects unknown shapes and dangling references", () => {
	const source = 'var _l_a,_l_b;function assignWasmExports(wasmExports){_l_a=Module["_l_a"]=wasmExports["l_a"];_l_b=Module["_l_b"]=wasmExports["l_b"]}var wasmImports={};';
	const unused = new Set(["l_b"]);
	assert.doesNotMatch(trimGlue(source, unused), /l_b/u);
	assert.match(trimGlue(source, unused), /wasmExports\["l_a"\]/u);
	assert.throws(() => trimGlue(source + "_l_b();", unused), /safely/u);
	assert.throws(() => trimGlue(source.replace("assignWasmExports", "other"), unused), /layout/u);
});

test("fail before optimizing invalid or changed inputs", async t => {
	await assert.rejects(planRuntime([]), /List every/u);
	const dir = await mkdtemp(resolve(tmpdir(), "vite-lean-"));
	t.after(() => rm(dir, { recursive: true }));
	const pkg = resolve(dir, "package.json");
	await writeFile(pkg, "{}");
	await assert.rejects(component(dir), /Unsupported/u);
	await writeFile(pkg, JSON.stringify({ leanBridge: {
		profile: "javascript-wasm-owned-v1"
		, component: "a"
		, componentIdentitySha256: "hash"
	} }));
	await mkdir(resolve(dir, "internal"));
	await writeFile(resolve(dir, "internal/descriptor.mjs"),
		'export default Object.freeze({...{"id":"a","buildHash":"hash","integrity":"old"}, sideModule: new URL("./component.wasm", import.meta.url)});');
	await writeFile(resolve(dir, "internal/component.wasm"), "changed");
	await assert.rejects(component(dir), /integrity mismatch/u);
});

const fixture = process.env.LEAN_BRIDGE_VITE_FIXTURE;

test("production build includes a lazy package, but rejects an omitted one", { skip: !fixture }, async () => {
	const root = resolve(fixture);
	const entry = resolve(root, "probe.mjs");
	const bundle = components => build({
		root, configFile: false, base: "./", logLevel: "error"
		, plugins: [specializeLean({ components }), {
			name: "virtual-probe"
			, resolveId: id => id === entry ? entry : null
			, load: id => id === entry
				? 'export { step } from "@lean-gallery/life"; export const lazy = () => import("@lean-gallery/dijkstra");'
				: null
		}]
		, build: {
			target: "esnext", write: false, assetsInlineLimit: 0
			, rollupOptions: { input: entry, external: /^node:/, preserveEntrySignatures: "strict" }
		}
	});
	await assert.rejects(bundle(["@lean-gallery/life"]), /Unlisted Lean component/u);
	const { output } = await bundle(["@lean-gallery/life", "@lean-gallery/dijkstra"]);
	const binaries = output.filter(file => file.fileName.endsWith(".wasm"));
	assert.equal(binaries.length, 3);
	assert.equal(binaries.filter(file => file.names.includes("main.wasm")).length, 1);
	assert.ok(output.some(file => file.isDynamicEntry));
});
