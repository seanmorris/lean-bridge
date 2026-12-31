/** @file Adversarial checks for the M2 graph analysis and the cyclic-value guard. */
import assert from "node:assert/strict";
import test from "node:test";
import { analyzeGraph, assertAcyclicValue } from "./graph.mjs";

const node = (id, edges = [], flags = []) => ({
	id
	, edges: edges.map(([kind, label, to]) => ({ kind, label, to }))
	, flags
});

/**
 * Require one path-qualified error.
 *
 * @param run - Call expected to throw.
 * @param code - Expected `error.code`.
 * @param path - Expected `error.path`, which must also start the message.
 */
const rejects = (run, code, path) => assert.throws(run, error => {
	assert.ok(error instanceof Error);
	assert.equal(error.code, code, error.message);
	assert.equal(error.path, path, error.message);
	assert.ok(error.message.startsWith(`${path}: `), error.message);
	return true;
});

const flagsOf = (result, id) => result.obligations.find(item => item.id === id).flags;

// A small fixed generator, so every run shuffles the same way.
const shuffler = seed => items => {
	const copy = [...items];
	for(let i = copy.length - 1; i > 0; i--)
	{
		seed = (seed * 1103515245 + 12345) % 2147483648;
		const j = seed % (i + 1);
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
};

test("an empty graph and a single node are valid", () => {
	assert.deepEqual(analyzeGraph({ nodes: [], roots: [] }), { components: [], obligations: [] });
	assert.deepEqual(analyzeGraph({ nodes: [node("only", [], ["b", "a", "b"])], roots: ["only"] }), {
		components: [["only"]]
		, obligations: [{ id: "only", flags: ["a", "b"] }]
	});
});

test("a recursive group shares the flags of a sibling listed after its backedge", () => {
	// A depth-first walk that remembers a node's flags as soon as it returns
	// gives `b` only what `a` had collected before `a` reached `late`.
	const result = analyzeGraph({
		roots: ["root"]
		, nodes: [
			node("root", [["storage", "first", "a"]])
			, node("a", [["storage", "next", "b"], ["storage", "tail", "late"]], ["from-a"])
			, node("b", [["storage", "back", "a"]], ["from-b"])
			, node("late", [], ["from-late"])
		]
	});
	assert.deepEqual(result.components, [["a", "b"], ["late"], ["root"]]);
	const everything = ["from-a", "from-b", "from-late"];
	assert.deepEqual(result.obligations, [
		{ id: "a", flags: everything }
		, { id: "b", flags: everything }
		, { id: "late", flags: ["from-late"] }
		, { id: "root", flags: everything }
	]);
});

test("nested recursive groups reach flags through a second backedge", () => {
	// inner: c <-> d. outer: a -> b -> c, d -> a. `tail` hangs off `b` and is listed last.
	const result = analyzeGraph({
		roots: ["a"]
		, nodes: [
			node("a", [["storage", "x", "b"]], ["a"])
			, node("b", [["storage", "x", "c"], ["provenance", "y", "tail"]])
			, node("c", [["storage", "x", "d"]])
			, node("d", [["storage", "x", "c"], ["storage", "y", "a"]], ["d"])
			, node("tail", [["storage", "x", "leaf"]])
			, node("leaf", [], ["leaf"])
		]
	});
	assert.deepEqual(result.components, [["a", "b", "c", "d"], ["leaf"], ["tail"]]);
	for(const id of ["a", "b", "c", "d"]) assert.deepEqual(flagsOf(result, id), ["a", "d", "leaf"]);
	assert.deepEqual(flagsOf(result, "tail"), ["leaf"]);
});

test("flags travel across storage, provenance, parent and alias edges alike", () => {
	const result = analyzeGraph({
		roots: ["a"]
		, nodes: [
			node("a", [["alias", "x", "b"]])
			, node("b", [["parent", "x", "c"]])
			, node("c", [["provenance", "x", "d"]])
			, node("d", [["storage", "x", "e"]])
			, node("e", [], ["end"])
		]
	});
	for(const id of ["a", "b", "c", "d", "e"]) assert.deepEqual(flagsOf(result, id), ["end"]);
	assert.equal(result.components.length, 5);
});

test("a diamond reaches its shared tail once and keeps unrelated branches apart", () => {
	const result = analyzeGraph({
		roots: ["top", "other"]
		, nodes: [
			node("top", [["storage", "l", "left"], ["storage", "r", "right"]])
			, node("left", [["storage", "x", "tail"]], ["left"])
			, node("right", [["storage", "x", "tail"]], ["right"])
			, node("tail", [], ["tail"])
			, node("other", [], ["other"])
		]
	});
	assert.deepEqual(flagsOf(result, "top"), ["left", "right", "tail"]);
	assert.deepEqual(flagsOf(result, "left"), ["left", "tail"]);
	assert.deepEqual(flagsOf(result, "right"), ["right", "tail"]);
	assert.deepEqual(flagsOf(result, "other"), ["other"]);
});

test("the result does not depend on the order of nodes, edges or roots", () => {
	const nodes = [
		node("root", [["storage", "a", "a"], ["alias", "z", "z"], ["provenance", "q", "q"]], ["r"])
		, node("a", [["storage", "b", "b"], ["storage", "c", "c"]], ["fa"])
		, node("b", [["storage", "a", "a"], ["parent", "z", "z"]], ["fb"])
		, node("c", [["storage", "q", "q"]], ["fc", "fa"])
		, node("q", [["storage", "c", "c"]], [])
		, node("z", [], ["fz"])
	];
	const expected = analyzeGraph({ nodes, roots: ["root"] });
	assert.deepEqual(expected.components, [["a", "b"], ["c", "q"], ["root"], ["z"]]);
	const shuffle = shuffler(20261230);
	for(let round = 0; round < 40; round++)
	{
		const mixed = shuffle(nodes).map(item => ({ ...item, edges: shuffle(item.edges), flags: shuffle(item.flags) }));
		const roots = shuffle(["root", "a", "z", "root", "q"]);
		assert.deepEqual(analyzeGraph({ nodes: mixed, roots }), expected);
	}
});

test("IDs and flags sort by UTF-16 code unit, not by locale", () => {
	const ids = ["a", "Z", "é", "é", "\u{1F600}", "￿", "", "10", "9"];
	const result = analyzeGraph({
		roots: ids
		, nodes: ids.map(id => node(id, [], [id]))
	});
	const order = [...ids].sort();
	assert.deepEqual(result.obligations.map(item => item.id), order);
	assert.deepEqual(result.components, order.map(id => [id]));
	// Composed and decomposed forms are different IDs.
	assert.notEqual(order.indexOf("é"), order.indexOf("é"));
	const all = analyzeGraph({ nodes: [node("x", [], ids)], roots: ["x"] });
	assert.deepEqual(all.obligations[0].flags, order);
});

test("names that collide with object members are ordinary strings", () => {
	const names = ["__proto__", "constructor", "hasOwnProperty", "toString", "length"];
	const result = analyzeGraph({
		roots: ["__proto__"]
		, nodes: names.map((id, i) => node(id
			, i + 1 < names.length ? [["storage", "__proto__", names[i + 1]]] : []
			, [id]))
	});
	assert.deepEqual(flagsOf(result, "__proto__"), [...names].sort());
	assert.deepEqual(flagsOf(result, "length"), ["length"]);
	assert.equal(Object.getPrototypeOf(result.obligations[0]), Object.prototype);
});

test("flag strings are never judged, only collected", () => {
	const odd = ["", " ", "FORBIDDEN", "__proto__", "a\u0000b", "x".repeat(5000)];
	const result = analyzeGraph({ nodes: [node("n", [], [...odd, ...odd])], roots: ["n"] });
	assert.deepEqual(result.obligations[0].flags, [...odd].sort());
});

test("duplicate IDs are rejected at the second use", () => {
	rejects(() => analyzeGraph({ nodes: [node("a"), node("b"), node("a")], roots: ["a"] }), "duplicate-id", "nodes[2].id");
});

test("two edges of one kind and label conflict or repeat", () => {
	const graph = second => ({
		roots: ["a"]
		, nodes: [node("a", [["storage", "x", "b"], ["alias", "y", "c"], second]), node("b"), node("c")]
	});
	rejects(() => analyzeGraph(graph(["storage", "x", "c"])), "conflicting-edge", "nodes[0].edges[2]");
	rejects(() => analyzeGraph(graph(["storage", "x", "b"])), "duplicate-edge", "nodes[0].edges[2]");
	// The same label under another kind is a different edge.
	assert.deepEqual(analyzeGraph(graph(["provenance", "x", "c"])).components, [["a"], ["b"], ["c"]]);
	assert.deepEqual(analyzeGraph(graph(["storage", "z", "b"])).components, [["a"], ["b"], ["c"]]);
});

test("edges and roots must name existing nodes", () => {
	rejects(() => analyzeGraph({ nodes: [node("a", [["storage", "x", "missing"]])], roots: ["a"] })
		, "dangling-edge", "nodes[0].edges[0].to");
	rejects(() => analyzeGraph({ nodes: [node("a")], roots: ["a", "missing"] }), "dangling-root", "roots[1]");
	rejects(() => analyzeGraph({ nodes: [node("a")], roots: [0] }), "invalid-root", "roots[0]");
	// A near miss is still missing.
	rejects(() => analyzeGraph({ nodes: [node("a", [["storage", "x", "A"]])], roots: ["a"] })
		, "dangling-edge", "nodes[0].edges[0].to");
});

test("every node must be reachable from a root", () => {
	rejects(() => analyzeGraph({ nodes: [node("a"), node("island")], roots: ["a"] }), "unreachable-node", "nodes[1]");
	rejects(() => analyzeGraph({ nodes: [node("a")], roots: [] }), "unreachable-node", "nodes[0]");
	// An island that points into the reachable part, and loops on itself, is still an island.
	rejects(() => analyzeGraph({
		roots: ["a"]
		, nodes: [
			node("a")
			, node("x", [["storage", "n", "y"], ["storage", "in", "a"]])
			, node("y", [["storage", "n", "x"]])
		]
	}), "unreachable-node", "nodes[1]");
});

test("a cycle made only of alias and parent edges is rejected", () => {
	rejects(() => analyzeGraph({ nodes: [node("a", [["alias", "self", "a"]])], roots: ["a"] })
		, "alias-parent-cycle", "nodes[0].edges[0]");
	rejects(() => analyzeGraph({
		roots: ["a"]
		, nodes: [node("a", [["parent", "up", "b"]]), node("b", [["parent", "up", "a"]])]
	}), "alias-parent-cycle", "nodes[1].edges[0]");
	const mixed = {
		roots: ["a"]
		, nodes: [
			node("a", [["storage", "data", "c"], ["alias", "x", "b"]])
			, node("b", [["parent", "y", "c"]])
			, node("c", [["alias", "z", "a"]])
		]
	};
	assert.throws(() => analyzeGraph(mixed), error => {
		assert.equal(error.code, "alias-parent-cycle");
		assert.equal(error.path, "nodes[2].edges[0]");
		assert.match(error.message, /"a" -alias:"x"-> "b" -parent:"y"-> "c" -alias:"z"-> "a"$/u);
		return true;
	});
});

test("an alias and parent cycle is rejected even inside a group with storage edges", () => {
	// a -> b -> a by storage makes one group. b -> c -> b by alias and parent hides in it.
	rejects(() => analyzeGraph({
		roots: ["a"]
		, nodes: [
			node("a", [["storage", "s", "b"]])
			, node("b", [["storage", "s", "a"], ["alias", "x", "c"]])
			, node("c", [["parent", "y", "b"], ["storage", "s", "a"]])
		]
	}), "alias-parent-cycle", "nodes[2].edges[0]");
});

test("cycles that pass through storage or provenance are allowed", () => {
	const allowed = [
		[node("a", [["storage", "self", "a"]])]
		, [node("a", [["provenance", "self", "a"]])]
		, [node("a", [["alias", "x", "b"]]), node("b", [["storage", "y", "a"]])]
		, [node("a", [["parent", "x", "b"]]), node("b", [["alias", "y", "c"]]), node("c", [["provenance", "z", "a"]])]
		// Two alias paths to one node share a target without a cycle.
		, [node("a", [["alias", "x", "b"], ["alias", "y", "c"]]), node("b", [["alias", "z", "c"]]), node("c")]
	];
	for(const nodes of allowed)
		assert.equal(analyzeGraph({ nodes, roots: ["a"] }).obligations.length, nodes.length);
	const long = Array.from({ length: 30 }, (_, i) => node(`n${i}`, [["alias", "x", `n${(i + 1) % 30}`]]));
	assert.throws(() => analyzeGraph({ nodes: long, roots: ["n0"] }), error => {
		assert.equal(error.code, "alias-parent-cycle");
		assert.match(error.message, /\.\.\. 22 more -> "n0"$/u);
		assert.ok(error.message.length < 600);
		return true;
	});
});

test("malformed nodes, edges and flags name the exact place", () => {
	const one = change => ({ nodes: [{ ...node("a", [["storage", "x", "a"]], ["f"]), ...change }], roots: ["a"] });
	rejects(() => analyzeGraph(null), "invalid-graph", "graph");
	rejects(() => analyzeGraph([]), "invalid-graph", "graph");
	rejects(() => analyzeGraph({ roots: [] }), "invalid-graph", "nodes");
	rejects(() => analyzeGraph({ nodes: {}, roots: [] }), "invalid-graph", "nodes");
	rejects(() => analyzeGraph({ nodes: [] }), "invalid-graph", "roots");
	rejects(() => analyzeGraph({ nodes: [null], roots: [] }), "invalid-node", "nodes[0]");
	rejects(() => analyzeGraph({ nodes: [[]], roots: [] }), "invalid-node", "nodes[0]");
	rejects(() => analyzeGraph(one({ id: 7 })), "invalid-node", "nodes[0].id");
	rejects(() => analyzeGraph(one({ edges: null })), "invalid-node", "nodes[0].edges");
	rejects(() => analyzeGraph(one({ flags: "f" })), "invalid-flags", "nodes[0].flags");
	rejects(() => analyzeGraph(one({ flags: ["ok", 3] })), "invalid-flags", "nodes[0].flags[1]");
	rejects(() => analyzeGraph(one({ edges: [null] })), "invalid-edge", "nodes[0].edges[0]");
	for(const kind of ["owner", "", "Storage", undefined, ["storage"], { toString: () => "storage" }])
		rejects(() => analyzeGraph(one({ edges: [{ kind, label: "x", to: "a" }] })), "invalid-edge", "nodes[0].edges[0].kind");
	rejects(() => analyzeGraph(one({ edges: [{ kind: "storage", to: "a" }] })), "invalid-edge", "nodes[0].edges[0].label");
	rejects(() => analyzeGraph(one({ edges: [{ kind: "storage", label: "x", to: 1 }] })), "invalid-edge", "nodes[0].edges[0].to");
});

test("limits must be positive safe integers with known names", () => {
	const graph = { nodes: [node("a")], roots: ["a"] };
	for(const limits of [null, [], 5, "x"]) rejects(() => analyzeGraph(graph, limits), "invalid-limits", "limits");
	for(const value of [0, -1, 1.5, "3", Infinity, NaN, 2 ** 53, null])
		rejects(() => analyzeGraph(graph, { maxWork: value }), "invalid-limits", 'limits["maxWork"]');
	rejects(() => analyzeGraph(graph, { maxnodes: 3 }), "invalid-limits", 'limits["maxnodes"]');
	rejects(() => assertAcyclicValue({}, { maxNodes: 3 }), "invalid-limits", 'limits["maxNodes"]');
	assert.equal(analyzeGraph(graph, { maxNodes: 1, maxEdges: 1, maxWork: 20 }).components.length, 1);
});

test("node and edge limits are checked before any element is read", () => {
	const unread = size => new Proxy([], {
		get: (target, key) => {
			if(key === "length") return size;
			throw new Error(`read ${String(key)}`);
		}
	});
	rejects(() => analyzeGraph({ nodes: unread(4097), roots: [] }), "node-limit", "nodes");
	rejects(() => analyzeGraph({ nodes: unread(3), roots: [] }, { maxNodes: 2 }), "node-limit", "nodes");
	rejects(() => analyzeGraph({ nodes: [{ id: "a", edges: unread(32769), flags: [] }], roots: ["a"] })
		, "edge-limit", "nodes[0].edges");
	// The edge limit covers the whole graph, not one node.
	const pair = [node("a", [["storage", "x", "b"], ["storage", "y", "b"]]), node("b", [["storage", "x", "a"]])];
	rejects(() => analyzeGraph({ nodes: pair, roots: ["a"] }, { maxEdges: 2 }), "edge-limit", "nodes[1].edges");
	assert.equal(analyzeGraph({ nodes: pair, roots: ["a"] }, { maxEdges: 3 }).components.length, 1);
});

test("the work limit stops flag, root and edge floods with a path", () => {
	const graph = { nodes: [node("a", [["storage", "x", "a"]], ["f"])], roots: ["a"] };
	assert.throws(() => analyzeGraph(graph, { maxWork: 3 }), error => error.code === "work-limit" && typeof error.path === "string");
	rejects(() => analyzeGraph({ nodes: [node("a", [], Array.from({ length: 50 }, (_, i) => `f${i}`))], roots: ["a"] }, { maxWork: 20 })
		, "work-limit", "nodes[0].flags[19]");
	rejects(() => analyzeGraph({ nodes: [node("a")], roots: new Array(100).fill("a") }, { maxWork: 30 })
		, "work-limit", "roots[29]");
	// A chain where every node adds a flag costs the square of its length to
	// propagate. The default budget refuses it instead of grinding through.
	const chain = Array.from({ length: 4000 }, (_, i) => node(`n${i}`, i < 3999 ? [["storage", "next", `n${i + 1}`]] : [], [`f${i}`]));
	assert.throws(() => analyzeGraph({ nodes: chain, roots: ["n0"] }), error => error.code === "work-limit");
	assert.equal(flagsOf(analyzeGraph({ nodes: chain.slice(0, 40).map((item, i) => i === 39 ? node("n39", [], ["f39"]) : item), roots: ["n0"] }), "n0").length, 40);
});

test("a deep chain and one large recursive group need no call stack", () => {
	const size = 4096;
	const ring = Array.from({ length: size }, (_, i) => node(`n${i}`, [["storage", "next", `n${(i + 1) % size}`]], i === size - 1 ? ["last"] : []));
	const cyclic = analyzeGraph({ nodes: ring, roots: ["n0"] });
	assert.equal(cyclic.components.length, 1);
	assert.equal(cyclic.components[0].length, size);
	assert.ok(cyclic.obligations.every(item => item.flags.length === 1 && item.flags[0] === "last"));
	const line = ring.map((item, i) => i === size - 1 ? node(item.id, [], ["last"]) : item);
	const straight = analyzeGraph({ nodes: line, roots: ["n0"] });
	assert.equal(straight.components.length, size);
	assert.deepEqual(flagsOf(straight, "n0"), ["last"]);
});

test("each input property is read once and results are independent copies", () => {
	const reads = { id: 0, edges: 0, flags: 0 };
	// Each property answers correctly on its first read and differently afterwards.
	const shifting = Object.defineProperties({}, {
		id: { get: () => reads.id++ ? "changed" : "a" }
		, edges: { get: () => reads.edges++ ? [{ kind: "alias", label: "x", to: "a" }] : [] }
		, flags: { get: () => reads.flags++ ? ["late"] : ["first"] }
	});
	const result = analyzeGraph({ nodes: [shifting], roots: ["a"] });
	assert.deepEqual(reads, { id: 1, edges: 1, flags: 1 });
	assert.deepEqual(result, { components: [["a"]], obligations: [{ id: "a", flags: ["first"] }] });
	const flags = ["x"];
	const shared = analyzeGraph({ nodes: [node("a", [["storage", "s", "b"]], flags), node("b", [["storage", "s", "a"]])], roots: ["a"] });
	flags.push("y");
	shared.obligations[0].flags.push("mutated");
	assert.deepEqual(shared.obligations[1].flags, ["x"]);
});

test("acyclic values pass, including values used in several places", () => {
	for(const value of [undefined, null, 1, "text", Symbol("s"), () => 0, new Uint8Array(4), [], {}, new Map(), new Set()])
		assert.equal(assertAcyclicValue(value), undefined);
	const shared = { name: "shared" };
	assertAcyclicValue({ a: shared, b: [shared, shared], c: new Map([[shared, shared]]), d: new Set([shared]) });
});

test("every use of a shared value is charged as its own copy", () => {
	// Root: 2 members. The shared value: 3 members, used twice. As a tree: 2 + 3 + 3.
	const shared = { x: 1, y: 2, z: 3 };
	const twice = { a: shared, b: shared };
	assertAcyclicValue(twice, { maxWork: 8 });
	rejects(() => assertAcyclicValue(twice, { maxWork: 7 }), "work-limit", "$.b");
	// The same shape written out as separate copies costs exactly the same.
	const copies = { a: { ...shared }, b: { ...shared } };
	assertAcyclicValue(copies, { maxWork: 8 });
	rejects(() => assertAcyclicValue(copies, { maxWork: 7 }), "work-limit", "$.b");
	// A repeated subtree is charged whole, not just its top level.
	const nested = { inner: shared, pad: 0 };
	const reused = [nested, nested, nested];
	assertAcyclicValue(reused, { maxWork: 3 + 3 * 5 });
	rejects(() => assertAcyclicValue(reused, { maxWork: 3 + 3 * 5 - 1 }), "work-limit", "$[2]");
	// Map keys and values and Set members are charged the same way.
	const keyed = new Map([[shared, shared]]);
	assertAcyclicValue(keyed, { maxWork: 2 + 3 + 3 });
	rejects(() => assertAcyclicValue(keyed, { maxWork: 7 }), "work-limit", "$<value 0>");
});

test("references that double at each level exhaust a small budget", () => {
	// Each level points twice at the level below: `levels + 1` objects, 2^levels paths.
	// As a tree, level n costs 2 + 2 * cost(n - 1), and the leaf costs 1.
	const doubled = levels => {
		let layer = { leaf: true };
		for(let i = 0; i < levels; i++) layer = { left: layer, right: layer };
		return layer;
	};
	const cost = levels => 3 * 2 ** levels - 2;
	for(const levels of [1, 5, 10])
	{
		assertAcyclicValue(doubled(levels), { maxWork: cost(levels) });
		assert.throws(() => assertAcyclicValue(doubled(levels), { maxWork: cost(levels) - 1 })
			, error => error.code === "work-limit");
	}
	// Going down the 60 `left` members costs 121. Coming back up, the second
	// use of levels 0 to 3 costs 1 + 4 + 10 + 22, and level 4's 46 passes 200.
	// That use is the `right` member 55 levels down: 57 path steps, 24 kept.
	const lefts = ".left".repeat(11);
	rejects(() => assertAcyclicValue(doubled(60), { maxWork: 200 }), "work-limit"
		, "$" + lefts + "<... 33 more ...>" + lefts + ".right");
	// The default budget refuses it too, and so does a depth whose tree size overflows a double.
	assert.throws(() => assertAcyclicValue(doubled(60)), error => error.code === "work-limit");
	const started = performance.now();
	assert.throws(() => assertAcyclicValue(doubled(5000)), error => error.code === "work-limit");
	assert.ok(performance.now() - started < 2000);
	// Still a cycle check first: closing the deepest level onto the top is a cycle, not a budget failure.
	const top = doubled(8);
	let bottom = top;
	while(bottom.left) bottom = bottom.left;
	bottom.up = top;
	assert.throws(() => assertAcyclicValue(top), error => error.code === "cyclic-value");
});

test("cyclic values are rejected with the path of the closing reference", () => {
	const self = {};
	self.me = self;
	rejects(() => assertAcyclicValue(self), "cyclic-value", "$.me");
	const outer = { list: [0, { "odd key": null }] };
	outer.list[1]["odd key"] = outer.list;
	assert.throws(() => assertAcyclicValue(outer), error => {
		assert.equal(error.code, "cyclic-value");
		assert.equal(error.path, '$.list[1]["odd key"]');
		assert.match(error.message, /refers back to \$\.list$/u);
		return true;
	});
	const map = new Map();
	map.set("k", { inner: map });
	rejects(() => assertAcyclicValue({ map }), "cyclic-value", "$.map<value 0>.inner");
	const keyed = new Map();
	keyed.set(keyed, 1);
	rejects(() => assertAcyclicValue(keyed), "cyclic-value", "$<key 0>");
	const set = new Set();
	set.add([set]);
	rejects(() => assertAcyclicValue([1, set]), "cyclic-value", "$[1]<member 0>[0]");
	// A cycle below a value that was first seen elsewhere is still found.
	const loop = { tail: {} };
	loop.tail.back = loop;
	rejects(() => assertAcyclicValue({ first: [loop], second: loop }), "cyclic-value", "$.first[0].tail.back");
});

test("the value guard needs no call stack and bounds its work", () => {
	let deep = {};
	const top = deep;
	for(let i = 0; i < 200000; i++) deep = deep.next = {};
	assertAcyclicValue(top);
	deep.next = top;
	assert.throws(() => assertAcyclicValue(top), error => {
		assert.equal(error.code, "cyclic-value");
		// The path keeps both ends and counts the middle, so it stays short.
		assert.equal(error.path, `$${".next".repeat(11)}<... 199978 more ...>${".next".repeat(12)}`);
		assert.match(error.message, /refers back to \$$/u);
		return true;
	});
	const long = "k".repeat(5000);
	const wide = { [long]: {} };
	wide[long].back = wide;
	assert.throws(() => assertAcyclicValue(wide), error => error.code === "cyclic-value" && error.path.length < 100);
});

test("oversized values stop at the work limit before their members are read", () => {
	const limit = { maxWork: 10 };
	assert.throws(() => assertAcyclicValue(Array.from({ length: 50 }, () => 0), limit)
		, error => error.code === "work-limit" && error.path === "$");
	assert.throws(() => assertAcyclicValue({ wide: new Array(2 ** 32 - 1) })
		, error => error.code === "work-limit" && error.path === "$.wide");
	assert.throws(() => assertAcyclicValue(new Set(Array.from({ length: 50 }, (_, i) => i)), limit)
		, error => error.code === "work-limit" && error.path === "$");
	assert.throws(() => assertAcyclicValue([new Map(Array.from({ length: 6 }, (_, i) => [i, i]))], limit)
		, error => error.code === "work-limit" && error.path === "$[0]");
	// A getter that returns a fresh object on every read never closes a cycle; the budget ends it.
	const fresh = () => Object.defineProperty({ pad: 1 }, "more", { enumerable: true, get: () => fresh() });
	assert.throws(() => assertAcyclicValue(fresh(), { maxWork: 50 })
		, error => error.code === "work-limit" && error.path.startsWith("$.more.more"));
});
