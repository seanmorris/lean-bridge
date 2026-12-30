/**
 * Check a finite graph of closed applications before any per-use rule reads
 * it. Find its strongly connected components and give every node the flags of
 * everything it can reach. Flag values are never judged here.
 *
 * @file
 */

const edgeKinds = new Set(["storage", "provenance", "parent", "alias"]);
// A cycle that follows only these edges never passes through stored data.
const structuralKinds = new Set(["parent", "alias"]);
const graphDefaults = Object.freeze({
	maxNodes: 4096
	, maxEdges: 32768
	, maxWork: 1000000
});
const valueDefaults = Object.freeze({ maxWork: 1000000 });

const fail = (code, path, message) => {
	throw Object.assign(new Error(`${path}: ${message}`), { code, path });
};

// Keep messages short even when an ID is megabytes long.
const quote = text => JSON.stringify(text.length > 64 ? `${text.slice(0, 61)}...` : text);

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

const readLimits = (limits, defaults) => {
	if(!isRecord(limits)) fail("invalid-limits", "limits", "expected an object");
	const result = { ...defaults };
	for(const key of Object.keys(limits))
	{
		const path = `limits[${quote(key)}]`;
		if(!Object.hasOwn(defaults, key)) fail("invalid-limits", path, "unknown limit");
		const value = limits[key];
		if(!Number.isSafeInteger(value) || value < 1)
			fail("invalid-limits", path, "expected a positive safe integer");
		result[key] = value;
	}
	return result;
};

// Count steps; the caller names the place only when the budget runs out.
const createBudget = limit => {
	let used = 0;
	return amount => (used += amount) > limit;
};

/**
 * Validate a graph, then return its strongly connected components and, for
 * every node, the union of the flags on itself and on every node it can reach
 * through edges of any kind.
 *
 * Rejected: duplicate IDs, two edges of one kind and label on a node, edges or
 * roots that name no node, nodes no root reaches, any cycle made only of alias
 * and parent edges, and graphs over the node, edge or work limits. Each error
 * carries `code` and `path`.
 *
 * The result does not depend on the order of nodes, edges or roots. IDs and
 * flags sort by UTF-16 code unit; components sort by their first ID.
 *
 * @param graph - Nodes with `id`, `edges` and `flags`, and the root IDs.
 * @param limits - Optional `maxNodes`, `maxEdges` and `maxWork`.
 */
export const analyzeGraph = (graph, limits = {}) => {
	const { maxNodes, maxEdges, maxWork } = readLimits(limits, graphDefaults);
	const over = createBudget(maxWork);
	const exhausted = path => fail("work-limit", path, `needs more than ${maxWork} steps`);
	if(!isRecord(graph)) fail("invalid-graph", "graph", "expected an object with nodes and roots");
	const { nodes, roots } = graph;
	if(!Array.isArray(nodes)) fail("invalid-graph", "nodes", "expected an array");
	if(!Array.isArray(roots)) fail("invalid-graph", "roots", "expected an array");
	const count = nodes.length;
	if(count > maxNodes) fail("node-limit", "nodes", `has ${count} nodes, more than ${maxNodes}`);

	// Read every input property once, so a getter cannot change it after its check.
	const ids = [], index = new Map(), records = [];
	for(let i = 0; i < count; i++)
	{
		const node = nodes[i], path = `nodes[${i}]`;
		if(over(1)) exhausted(path);
		if(!isRecord(node)) fail("invalid-node", path, "expected an object");
		const { id, edges, flags } = node;
		if(typeof id !== "string") fail("invalid-node", `${path}.id`, "expected a string");
		if(index.has(id))
			fail("duplicate-id", `${path}.id`, `${quote(id)} is also nodes[${index.get(id)}].id`);
		if(!Array.isArray(edges)) fail("invalid-node", `${path}.edges`, "expected an array");
		if(!Array.isArray(flags)) fail("invalid-flags", `${path}.flags`, "expected an array");
		index.set(id, i);
		ids.push(id);
		records.push({ edges, flags });
	}

	const targets = [], edgeKind = [], edgeLabel = [], ownFlags = [];
	let edgeCount = 0;
	for(let i = 0; i < count; i++)
	{
		const { edges, flags } = records[i], path = `nodes[${i}]`;
		const size = edges.length;
		edgeCount += size;
		if(edgeCount > maxEdges)
			fail("edge-limit", `${path}.edges`, `the graph has more than ${maxEdges} edges`);
		const seen = new Map(), out = [], outKinds = [], outLabels = [];
		for(let j = 0; j < size; j++)
		{
			const edge = edges[j], at = `${path}.edges[${j}]`;
			if(over(1)) exhausted(at);
			if(!isRecord(edge)) fail("invalid-edge", at, "expected an object");
			const { kind, label, to } = edge;
			if(!edgeKinds.has(kind))
				fail("invalid-edge", `${at}.kind`, "expected storage, provenance, parent or alias");
			if(typeof label !== "string") fail("invalid-edge", `${at}.label`, "expected a string");
			if(typeof to !== "string") fail("invalid-edge", `${at}.to`, "expected a string");
			let labels = seen.get(kind);
			if(labels === undefined) seen.set(kind, labels = new Map());
			const earlier = labels.get(label);
			if(earlier !== undefined)
			{
				const same = earlier.to === to;
				fail(same ? "duplicate-edge" : "conflicting-edge", at
					, `${kind} edge ${quote(label)} ${same ? "repeats" : "names another node than"} edges[${earlier.j}]`);
			}
			labels.set(label, { to, j });
			const target = index.get(to);
			if(target === undefined) fail("dangling-edge", `${at}.to`, `${quote(to)} is not a node`);
			out.push(target);
			outKinds.push(kind);
			outLabels.push(label);
		}
		const own = [], flagCount = flags.length;
		for(let j = 0; j < flagCount; j++)
		{
			const flag = flags[j];
			if(over(1)) exhausted(`${path}.flags[${j}]`);
			if(typeof flag !== "string") fail("invalid-flags", `${path}.flags[${j}]`, "expected a string");
			own.push(flag);
		}
		targets.push(out);
		edgeKind.push(outKinds);
		edgeLabel.push(outLabels);
		ownFlags.push(own);
	}

	// Every node must be reachable from a root. No loop below uses the call stack.
	const reached = new Uint8Array(count), queue = [];
	const rootCount = roots.length;
	for(let k = 0; k < rootCount; k++)
	{
		const root = roots[k], path = `roots[${k}]`;
		if(over(1)) exhausted(path);
		if(typeof root !== "string") fail("invalid-root", path, "expected a node ID string");
		const at = index.get(root);
		if(at === undefined) fail("dangling-root", path, `${quote(root)} is not a node`);
		if(!reached[at])
		{
			reached[at] = 1;
			queue.push(at);
		}
	}
	while(queue.length)
	{
		const node = queue.pop();
		for(const target of targets[node])
		{
			if(over(1)) exhausted(`nodes[${node}].edges`);
			if(reached[target]) continue;
			reached[target] = 1;
			queue.push(target);
		}
	}
	for(let i = 0; i < count; i++)
		if(!reached[i]) fail("unreachable-node", `nodes[${i}]`, `${quote(ids[i])} is not reachable from any root`);

	// A cycle of alias and parent edges alone is rejected, even inside a
	// larger group that also has storage or provenance edges.
	const state = new Uint8Array(count), cursor = new Uint32Array(count), via = new Int32Array(count);
	for(let start = 0; start < count; start++)
	{
		if(state[start]) continue;
		const trail = [start];
		state[start] = 1;
		while(trail.length)
		{
			const node = trail[trail.length - 1];
			let descended = false;
			while(cursor[node] < targets[node].length)
			{
				const j = cursor[node]++;
				if(over(1)) exhausted(`nodes[${node}].edges[${j}]`);
				if(!structuralKinds.has(edgeKind[node][j])) continue;
				const next = targets[node][j];
				if(state[next] === 1)
				{
					via[node] = j;
					const cycle = trail.slice(trail.indexOf(next));
					const steps = cycle.slice(0, 8).map(member =>
						`${quote(ids[member])} -${edgeKind[member][via[member]]}:${quote(edgeLabel[member][via[member]])}->`);
					if(cycle.length > 8) steps.push(`... ${cycle.length - 8} more ->`);
					fail("alias-parent-cycle", `nodes[${node}].edges[${j}]`
						, `cycle of alias and parent edges only: ${steps.join(" ")} ${quote(ids[next])}`);
				}
				if(state[next] === 0)
				{
					via[node] = j;
					state[next] = 1;
					trail.push(next);
					descended = true;
					break;
				}
			}
			if(descended) continue;
			state[node] = 2;
			trail.pop();
		}
	}

	// Tarjan's algorithm finishes a component only after every component it
	// can reach. So one pass gives each component its complete flag set: its
	// members' own flags and the finished sets of the components they point to.
	// Members share that set, which covers an edge listed after a backedge.
	const order = new Int32Array(count).fill(-1), low = new Int32Array(count);
	const onStack = new Uint8Array(count), component = new Int32Array(count).fill(-1);
	const next = new Uint32Array(count), pending = [], members = [], flagSets = [];
	let visited = 0;
	for(let start = 0; start < count; start++)
	{
		if(order[start] !== -1) continue;
		const frames = [start];
		order[start] = low[start] = visited++;
		pending.push(start);
		onStack[start] = 1;
		while(frames.length)
		{
			const node = frames[frames.length - 1];
			if(next[node] < targets[node].length)
			{
				const target = targets[node][next[node]++];
				if(over(1)) exhausted(`nodes[${node}].edges[${next[node] - 1}]`);
				if(order[target] === -1)
				{
					order[target] = low[target] = visited++;
					pending.push(target);
					onStack[target] = 1;
					frames.push(target);
				}
				else if(onStack[target] && order[target] < low[node]) low[node] = order[target];
				continue;
			}
			frames.pop();
			if(frames.length)
			{
				const parent = frames[frames.length - 1];
				if(low[node] < low[parent]) low[parent] = low[node];
			}
			if(low[node] !== order[node]) continue;
			const group = [], id = members.length;
			let member;
			do
			{
				member = pending.pop();
				onStack[member] = 0;
				component[member] = id;
				group.push(member);
			}
			while(member !== node);
			const flags = new Set(), merged = new Set();
			for(const item of group)
			{
				for(const flag of ownFlags[item])
				{
					if(over(1)) exhausted(`nodes[${item}].flags`);
					flags.add(flag);
				}
				for(const target of targets[item])
				{
					const other = component[target];
					if(over(1)) exhausted(`nodes[${item}].edges`);
					if(other === id || merged.has(other)) continue;
					merged.add(other);
					for(const flag of flagSets[other])
					{
						if(over(1)) exhausted(`nodes[${item}].edges`);
						flags.add(flag);
					}
				}
			}
			members.push(group);
			flagSets.push(flags);
		}
	}

	const components = members.map(group => group.map(item => ids[item]).sort())
		.sort((left, right) => left[0] < right[0] ? -1 : 1);
	const sorted = flagSets.map(flags => [...flags].sort());
	const obligations = [];
	for(let i = 0; i < count; i++)
	{
		const flags = sorted[component[i]];
		if(over(flags.length + 1)) exhausted(`nodes[${i}]`);
		obligations.push({ id: ids[i], flags: [...flags] });
	}
	obligations.sort((left, right) => left.id < right.id ? -1 : 1);
	return { components, obligations };
};

const isComposite = value => value !== null && typeof value === "object" && !ArrayBuffer.isView(value);

const keySegment = key => key.length <= 64 && /^[A-Za-z_$][\w$]*$/u.test(key) ? `.${key}` : `[${quote(key)}]`;

// A path through thousands of levels keeps its two ends and counts the rest.
const joinPath = segments => segments.length <= 24 ? segments.join("")
	: `${segments.slice(0, 12).join("")}<... ${segments.length - 24} more ...>${segments.slice(-12).join("")}`;

// Open one composite value. Report its size before any member is read, then
// hand out `[path segment, member]` pairs one at a time.
const openValue = value => {
	if(Array.isArray(value))
	{
		const size = value.length;
		let i = 0;
		return { size, next: () => i < size ? [`[${i}]`, value[i++]] : undefined };
	}
	if(value instanceof Map || value instanceof Set)
	{
		const keyed = value instanceof Map;
		const count = Object.getOwnPropertyDescriptor(keyed ? Map.prototype : Set.prototype, "size").get.call(value);
		const entries = (keyed ? Map.prototype.entries : Set.prototype.values).call(value);
		let i = 0, held;
		const next = () => {
			if(held !== undefined)
			{
				const item = [`<value ${i++}>`, held[0]];
				held = undefined;
				return item;
			}
			const step = entries.next();
			if(step.done) return undefined;
			if(!keyed) return [`<member ${i++}>`, step.value];
			held = [step.value[1]];
			return [`<key ${i}>`, step.value[0]];
		};
		return { size: keyed ? count * 2 : count, next };
	}
	const keys = Object.keys(value), size = keys.length;
	let i = 0;
	const next = () => {
		if(i >= size) return undefined;
		const key = keys[i++];
		return [keySegment(key), value[key]];
	};
	return { size, next };
};

/**
 * Reject a JavaScript value that contains itself, however deep. A value used
 * in several places is allowed, but every use is charged as if it were its own
 * copy, repeated subtree included. So a value whose references double at each
 * level runs out of budget the way the equal tree would, without being walked
 * again. Typed arrays and functions count as leaves. The error carries `code`
 * and `path`; a path deeper than 24 steps keeps 12 from each end.
 *
 * @param value - Any value, usually parsed input.
 * @param limits - Optional `maxWork`.
 */
export const assertAcyclicValue = (value, limits = {}) => {
	const { maxWork } = readLimits(limits, valueDefaults);
	if(!isComposite(value)) return;
	const over = createBudget(maxWork);
	// The work each finished value took, counted as a tree.
	const frames = [], active = new Set(), costs = new WeakMap();
	const pathOf = (depth, last = []) =>
		joinPath([...frames.slice(0, depth).map(frame => frame.segment), ...last]);
	// One charge above the limit already fails, so larger sums are not kept exactly.
	const bounded = amount => Math.min(amount, maxWork + 1);
	const charge = (amount, last) => {
		if(over(bounded(amount)))
			fail("work-limit", pathOf(frames.length, last), `needs more than ${maxWork} steps`);
	};
	const enter = (item, segment) => {
		active.add(item);
		const { size, next } = openValue(item);
		frames.push({ item, segment, next, cost: bounded(size) });
		charge(size);
	};
	enter(value, "$");
	while(frames.length)
	{
		const frame = frames[frames.length - 1];
		const step = frame.next();
		if(step === undefined)
		{
			active.delete(frame.item);
			costs.set(frame.item, frame.cost);
			frames.pop();
			if(frames.length)
			{
				const parent = frames[frames.length - 1];
				parent.cost = bounded(parent.cost + frame.cost);
			}
			continue;
		}
		const [segment, member] = step;
		if(!isComposite(member)) continue;
		if(active.has(member))
		{
			const depth = frames.findIndex(candidate => candidate.item === member) + 1;
			fail("cyclic-value", pathOf(frames.length, [segment]), `refers back to ${pathOf(depth)}`);
		}
		const known = costs.get(member);
		if(known === undefined)
		{
			enter(member, segment);
			continue;
		}
		// A further use costs what walking that value again would cost.
		charge(known, [segment]);
		frame.cost = bounded(frame.cost + known);
	}
};
