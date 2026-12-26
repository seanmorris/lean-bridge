/** @file Inspect only the untimed process, without rewriting installed packages. */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const entry = import.meta.resolve("@lean-bridge/runtime");
const factory = new URL("./internal/main.mjs", entry);
const wrapper = "import create from " + JSON.stringify(factory.href)
	+ ";export default async options => globalThis.observeBridge(await create(options));";
const dispatch = Number(process.argv[3]);
const empty = () => ({ allocations: 0, bytes: 0, frees: 0, validations: 0, operations: 0 });
let counters = empty(), runtime;
globalThis.observeBridge = module => {
	assert.equal(runtime, undefined, "A second runtime was initialized");
	runtime = module;
	const { _malloc, _free, _bridge_scalar_call: invoke } = module;
	module._malloc = bytes => {
		const pointer = _malloc(bytes);
		if(pointer)
		{
			counters.allocations++;
			counters.bytes += bytes;
		}
		return pointer;
	};
	module._free = pointer => {
		if(pointer) counters.frees++;
		return _free(pointer);
	};
	module._bridge_scalar_call = (name, frame) => {
		const view = new DataView(module.HEAP8.buffer);
		// Owned bindings also send lifecycle messages. Only dispatch is a
		// method call. Its index, like a copied frame's ABI, uses bit 31
		// to request validation without executing the operation.
		const symbol = String.fromCharCode(...module.HEAP8.subarray(name, name + 12));
		const owned = symbol.startsWith("lbjs_");
		assert.ok(owned || symbol === "lean_bridge_", "Unknown dispatch: " + symbol);
		if(!owned || view.getUint32(frame + 12, true) === dispatch)
		{
			const word = view.getUint32(frame + (owned ? 16 : 0), true);
			if(word & 0x80000000) counters.validations++;
			else counters.operations++;
		}
		return invoke(name, frame);
	};
	return module;
};

const hooks = registerHooks({
	resolve: (id, context, next) => {
		if(id === "./internal/main.mjs" && context.parentURL === entry)
			return { url: "data:text/javascript," + encodeURIComponent(wrapper), shortCircuit: true };
		return next(id, context);
	}
});

/** Snapshot the live shared runtime after imports or a group of operations. */
export function snapshot()
{
	return {
		handles: runtime._bridge_lean_live_handles()
		, frames: runtime._bridge_lean_active_frames()
		, identities: runtime._bridge_owned_runtime_identities()
		, components: runtime._bridge_owned_runtime_components()
		, ready: runtime._bridge_owned_runtime_can_shutdown()
		, memoryBytes: runtime.HEAP8.byteLength
	};
}

/** Start counting after module initialization and warmup. */
export function start()
{
	hooks.deregister();
	delete globalThis.observeBridge;
	counters = empty();
}

/** Return allocation and call counts for the preceding group of operations. */
export function take()
{
	const previous = counters;
	counters = empty();
	return previous;
}
