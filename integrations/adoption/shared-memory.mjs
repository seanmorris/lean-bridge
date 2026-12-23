/** @file Observe the two trial packages in both import orders, each in a fresh Node process. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const modules = { discount: "@lean-gallery/discount", matching: "@lean-gallery/matching" };
const order = {
	currency: "USD", discount: 1000n
	, items: [1, 2, 3].map(id => ({ id, price: 1000n, quantity: 1n, eligible: true }))
};
const lines = [334n, 333n, 333n].map((discount, i) => ({
	id: i + 1, quantity: 1n, discount, paid: 1000n - discount
}));
const options = [{ left: 0, right: 1 }, { left: 1, right: 1 }];
const proposal = { pairs: [options[0]], left: [], right: [1] };

const verify = {
	discount: api => {
		assert.deepEqual(api.allocateDiscount(order), { ok: { currency: "USD", lines } });
	}
	, matching: api => {
		const graph = api.graph(options);
		try
		{
			assert.deepEqual(api.check({ graph, ...proposal }), { ok: proposal.pairs });
		} finally
		{
			graph.dispose();
		}
	}
};

// Observe object identity, not just equal byte lengths. These loaders use
// env.memory for imports and memory for exports. Hooks live only in the child.
const observeMemory = () => {
	const memories = new Set();
	let imports = 0;
	const observe = (instance, bindings) => {
		const supplied = bindings?.env?.memory;
		if(supplied instanceof WebAssembly.Memory)
		{
			memories.add(supplied);
			imports++;
		}
		const exported = instance.exports.memory;
		if(exported instanceof WebAssembly.Memory) memories.add(exported);
	};
	const instantiate = WebAssembly.instantiate;
	WebAssembly.instantiate = async (bytes, bindings) => {
		const result = await instantiate(bytes, bindings);
		observe(result.instance ?? result, bindings);
		return result;
	};
	WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
		/**
		 * Observe modules loaded with the synchronous constructor.
		 *
		 * @param target - Original WebAssembly.Instance constructor.
		 * @param args - Module and imports supplied by the loader.
		 */
		construct(target, args) {
			const instance = Reflect.construct(target, args);
			observe(instance, args[1]);
			return instance;
		}
	});
	return {
		/** Count imports so each package has to show its own use of memory. */
		get imports() { return imports; }
		, bytes: () => {
			assert.equal(memories.size, 1, "Expected one shared WebAssembly.Memory");
			return [...memories][0].buffer.byteLength;
		}
	};
};

const trial = async first => {
	const memory = observeMemory();
	const snapshots = {};
	const load = async name => {
		const before = memory.imports;
		const api = await import(modules[name]);
		verify[name](api);
		assert.ok(memory.imports > before, "No Wasm memory import observed for " + name);
		snapshots[name] = memory.bytes();
		return api;
	};
	const second = first === "discount" ? "matching" : "discount";
	const a = await load(first);
	const b = await load(second);
	for(let i = 1; i <= 1000; i++)
	{
		verify[first](a);
		verify[second](b);
		if([1, 100, 1000].includes(i)) snapshots["pair" + i] = memory.bytes();
	}
	await a.close();
	verify[second](b);
	snapshots.afterClose = memory.bytes();
	await b.close();
	return { first, second, snapshots };
};

const first = process.argv[2];
if(first)
{
	assert.ok(Object.hasOwn(modules, first));
	console.log(JSON.stringify(await trial(first)));
}
else
{
	const script = fileURLToPath(import.meta.url);
	const trials = Object.keys(modules).map(name =>
		JSON.parse(execFileSync(process.execPath, [script, name])));
	console.log(JSON.stringify({ node: process.version, unit: "Wasm linear memory bytes", trials }, null, 2));
}
