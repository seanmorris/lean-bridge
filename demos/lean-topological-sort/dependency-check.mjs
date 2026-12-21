/** @file Shared checks for the gallery and an offline installation. */
import assert from "node:assert/strict";

/**
 * Exercise the public API with disconnected components, repeated edges and bad inputs.
 *
 * @param analyze Public dependency analysis function.
 */
export async function checkDependencies(analyze)
{
	assert.deepEqual(await analyze({ nodes: [], edges: [] }),
		{ kind: "order", vertices: [], components: [], cyclicComponents: [] });
	const nodes = ["app", 42, "42", "__proto__"];
	const edges = [[42, "app"], [42, "app"], ["42", 42]];
	const pending = analyze({ nodes, edges });
	edges[0][1] = 42;
	nodes.pop();
	const ordered = await pending;
	assert.equal(ordered.kind, "order");
	assert.deepEqual(new Set(ordered.vertices), new Set([...nodes, "__proto__"]));
	assert.deepEqual(ordered.vertices.filter(id => id !== "__proto__"), ["42", 42, "app"]);
	assert.equal(ordered.components.length, 4);
	assert.deepEqual(ordered.cyclicComponents, []);

	const loop = await analyze({ nodes: ["solo"], edges: [["solo", "solo"]] });
	assert.deepEqual(loop, { kind: "cycle", vertices: ["solo"], components: [["solo"]], cyclicComponents: [["solo"]] });
	const graph = { nodes: ["alone", "a", "b", "c", "d", "tail"]
		, edges: [["a", "b"], ["b", "a"], ["b", "c"], ["c", "d"], ["d", "c"], ["d", "tail"]] };
	const cycle = await analyze(graph);
	assert.equal(cycle.kind, "cycle");
	assert.equal(cycle.vertices.length, 2);
	for(const [i, from] of cycle.vertices.entries())
		assert.ok(graph.edges.some(([u, v]) => u === from && v === cycle.vertices[1 - i]));
	assert.deepEqual(cycle.cyclicComponents.map(group => group.join("")).sort(), ["ab", "cd"]);
	assert.equal(cycle.components.length, 4);
	await assert.rejects(analyze({ nodes: [0, 0], edges: [] }), /Duplicate node/);
	await assert.rejects(analyze({ nodes: [""], edges: [] }), /Invalid node/);
	await assert.rejects(analyze({ nodes: [0], edges: [[0, 1]] }), /Unknown endpoint/);
	await assert.rejects(analyze({ nodes: [0], edges: [[0]] }), /Expected a pair/);
}
