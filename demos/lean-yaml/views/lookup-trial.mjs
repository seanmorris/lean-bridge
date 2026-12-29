/** @file Opt-in Node experiment for the pinned Emscripten 6.0.6 loader. No changes on disk. */
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";

const digest = "e30bb1084ca5420eca78d5fabc88aabf72b539b30950e9e2df946b0b0d7d5fdb";
const find = "newSymIndex=Object.keys(lib.exports).indexOf(symbol);";
const guard = "if(newSymIndex==-1||";
const insert = "result=addFunction(result,result.sig);HEAPU32[symbolIndex>>2]=newSymIndex";
let applied = false;

registerHooks({
	/**
	 * Load only the measured Wasm runtime with the experimental lookup.
	 *
	 * @param url Resolved module location.
	 * @param context Module loader context.
	 * @param nextLoad Remaining Node loaders.
	 */
	load(url, context, nextLoad) {
		const loaded = nextLoad(url, context);
		if(!url.endsWith("/@lean-bridge/runtime/internal/main.mjs")) return loaded;
		const original = Buffer.from(loaded.source);
		if(loaded.format !== "module" || createHash("sha256").update(original).digest("hex") !== digest)
			throw new Error("Unexpected runtime in lookup trial");
		const code = original.toString();
		if(code.split(find + guard).length !== 2 || code.split(insert).length !== 2)
			throw new Error("Expected a unique lookup and function registration");
		// Emscripten only needs the enumeration index when adding a new function.
		// Keep the same enumerable own-property and stub tests on *every* call.
		// Resolve the index before addFunction, preserving the original table order.
		const source = code.replace(find + guard,
			"if(!Object.prototype.propertyIsEnumerable.call(lib.exports,symbol)||")
			.replace(insert, find + insert);
		applied = true;
		return { ...loaded, source };
	}
});

process.once("beforeExit", () => {
	if(!applied) throw new Error("Lookup trial did not load its expected runtime");
});
