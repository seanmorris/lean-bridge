/**
 * Scoped topological-sort editor; React owns the surrounding page and controller lifetime.
 *
 * @file
 */

import * as runtimeModule from "./runtime.mjs";
import * as graphModule from "./graph.mjs";
import { measureSyncBenchmark } from "../shared/browser-benchmark.mjs";
import { createUndoLine } from "../shared/undo-line.mjs";

/**
 * Mount the existing editor within one route-owned scaffold.
 *
 * @param root Workbench element containing the controls and drawing surfaces.
 * @param scope Resource lifetime, including late prepared Wasm handles.
 * @param saved Page-memory input snapshot, empty on a new document.
 */
export const mountWorkbench = async (root, scope, saved = {}) => {
	const { prepareSort, ready } = scope.runtime(runtimeModule);
	const { analyzeDependencies } = scope.runtime(graphModule);
	const byId = id => root.querySelector("#" + id);
	const elements = {
		canvas: byId("graph-canvas")
		, dependencies: byId("dependency-list")
		, edgeCount: byId("edge-count")
		, edges: byId("graph-edges")
		, layer: byId("task-layer")
		, name: byId("task-name")
		, runtime: byId("runtime-status")
		, schedule: byId("schedule")
		, scheduleTitle: byId("schedule-title")
		, solveTime: byId("solve-time")
		, taskCount: byId("task-count")
		, verdict: root.querySelector(".verdict")
		, verdictCopy: byId("verdict-copy")
		, verdictTitle: byId("verdict-title")
	};

	const healthyTasks = () => [
		["Schema", .10, .25]
		, ["Types", .10, .72]
		, ["API", .35, .20]
		, ["UI", .35, .68]
		, ["Unit tests", .59, .18]
		, ["Bundle", .59, .67]
		, ["E2E", .82, .28]
		, ["Release", .86, .72]
	].map(([name, x, y]) => ({ name, x, y }));
	const healthyEdges = () => [
		[0, 2], [0, 3], [1, 2], [1, 3], [2, 4], [2, 6]
		, [3, 5], [3, 6], [4, 7], [5, 6], [6, 7]
	];

	let tasks = saved.tasks ?? healthyTasks();
	let edges = saved.edges ?? healthyEdges();
	let selected = saved.selected ?? 5;
	// The dependency "Introduce a cycle" added, so the same button can take it out again.
	let addedEdge = saved.addedEdge ?? null;
	let notice = "";
	let result = null;
	let solveRevision = 0;
	let drag = null;
	scope.remember(() => ({ tasks, edges, selected, addedEdge }));

	const edgeKey = (source, target) => `${source}:${target}`;
	// Keep every card inside the canvas: a card's center stays at least half a card from either edge.
	const cardLeft = task => `clamp(var(--card-half), ${task.x * 100}%, calc(100% - var(--card-half)))`;
	const hasEdge = ([source, target]) => edges.some(edge => edge[0] === source && edge[1] === target);
	const copyGraph = () => ({
		tasks: tasks.map(task => ({ ...task }))
		, edges: edges.map(edge => [...edge])
		, selected
		, addedEdge: addedEdge && [...addedEdge]
	});
	const sameGraph = next => JSON.stringify([tasks, edges.map(String).sort()])
		=== JSON.stringify([next.tasks, next.edges.map(String).sort()]);
	// A dependency order of the current graph, or null when the graph has a cycle.
	const acyclicOrder = () => {
		const indegree = tasks.map(() => 0);
		for(const [, target] of edges) indegree[target] += 1;
		const order = indegree.flatMap((count, vertex) => count ? [] : [vertex]);
		for(let head = 0; head < order.length; head += 1)
		{
			for(const [source, target] of edges) if(source === order[head] && --indegree[target] === 0) order.push(target);
		}
		return order.length === tasks.length ? order : null;
	};
	// The longest chain of dependencies, first task first. Ties go to the lower task number.
	// An edge from its last task back to its first closes a cycle through the reader's own tasks.
	const longestChain = () => {
		const order = acyclicOrder();
		if(!order || !edges.length) return null;
		const length = tasks.map(() => 0);
		const previous = tasks.map(() => -1);
		for(const vertex of order)
		{
			for(const [source, target] of edges)
			{
				if(source !== vertex) continue;
				if(length[vertex] + 1 > length[target] || length[vertex] + 1 === length[target] && vertex < previous[target])
				{
					length[target] = length[vertex] + 1;
					previous[target] = vertex;
				}
			}
		}
		let last = 0;
		length.forEach((value, vertex) => { if(value > length[last]) last = vertex; });
		const chain = [last];
		while(previous[chain[0]] !== -1) chain.unshift(previous[chain[0]]);
		return chain;
	};
	const cycleEdges = () => {
		const values = new Set();
		if(result?.kind !== "cycle") return values;
		result.vertices.forEach((source, index) => values.add(edgeKey(
			source, result.vertices[(index + 1) % result.vertices.length]
		)));
		return values;
	};
	const cardBounds = card => {
		const canvas = elements.canvas.getBoundingClientRect();
		const box = card.getBoundingClientRect();
		return {
			height: box.height
			, width: box.width
			, x: box.left - canvas.left + box.width / 2
			, y: box.top - canvas.top + box.height / 2
		};
	};
	const boundaryPoint = (origin, destination, padding) => {
		const dx = destination.x - origin.x;
		const dy = destination.y - origin.y;
		if(Math.abs(dx) < .001 && Math.abs(dy) < .001)
			return { x: origin.x + origin.width / 2 + padding, y: origin.y };
		const horizontal = Math.abs(dx) < .001 ? Number.POSITIVE_INFINITY
			: (origin.width / 2 + padding) / Math.abs(dx);
		const vertical = Math.abs(dy) < .001 ? Number.POSITIVE_INFINITY
			: (origin.height / 2 + padding) / Math.abs(dy);
		const scale = Math.min(horizontal, vertical);
		return { x: origin.x + dx * scale, y: origin.y + dy * scale };
	};
	const edgePath = (source, target) => {
		const start = boundaryPoint(source, target, 4);
		const end = boundaryPoint(target, source, 9);
		const direction = end.x < start.x ? -1 : 1;
		const offset = Math.max(34, Math.abs(end.x - start.x) * .42);
		return `M ${start.x} ${start.y} C ${start.x + offset * direction} ${start.y}, `
			+ `${end.x - offset * direction} ${end.y}, ${end.x} ${end.y}`;
	};

	const renderEdges = () => {
		for(const node of [...elements.edges.querySelectorAll(".graph-edge")]) node.remove();
		const cards = [...elements.layer.children];
		const highlighted = cycleEdges();
		for(const [source, target] of edges)
		{
			const path = edgePath(cardBounds(cards[source]), cardBounds(cards[target]));
			for(const hit of [false, true])
			{
				const node = document.createElementNS("http://www.w3.org/2000/svg", "path");
				node.setAttribute("d", path);
				node.setAttribute("class", `graph-edge${hit ? " hit" : ""}`
					+ `${!hit && highlighted.has(edgeKey(source, target)) ? " cycle" : ""}`);
				if(hit)
				{
					node.setAttribute("role", "button");
					node.setAttribute("aria-label", `Remove ${tasks[source].name} to ${tasks[target].name}`);
					scope.listen(node, "click", () => {
						edited();
						edges = edges.filter(edge => edge[0] !== source || edge[1] !== target);
						void solve();
					});
				}
				elements.edges.append(node);
			}
		}
	};

	const renderEditor = () => {
		elements.name.value = tasks[selected]?.name || "";
		elements.dependencies.replaceChildren(...tasks.map((task, index) => {
			if(index === selected) return document.createComment("selected task");
			const active = edges.some(([source, target]) => source === index && target === selected);
			const button = document.createElement("button");
			button.className = "dependency-toggle";
			button.dataset.source = String(index);
			button.setAttribute("aria-pressed", String(active));
			const name = document.createElement("span");
			name.textContent = task.name;
			button.append(name, document.createElement("i"));
			scope.listen(button, "click", () => {
				edited();
				if(active) edges = edges.filter(([source, target]) => source !== index || target !== selected);
				else edges.push([index, selected]);
				void solve();
			});
			return button;
		}));
	};

	const renderCards = () => {
		const cycle = new Set(result?.kind === "cycle" ? result.vertices : []);
		const positions = new Map(result?.kind === "order"
			? [...result.vertices].map((vertex, index) => [vertex, index + 1]) : []);
		elements.layer.replaceChildren(...tasks.map((task, index) => {
			const button = document.createElement("button");
			button.className = `task-card${index === selected ? " selected" : ""}`
				+ `${cycle.has(index) ? " cycle" : ""}${positions.has(index) ? " order" : ""}`;
			button.style.left = cardLeft(task);
			button.style.top = `${task.y * 100}%`;
			button.dataset.task = String(index);
			const number = document.createElement("span");
			number.className = "task-index";
			number.textContent = String(positions.get(index) ?? String(index + 1).padStart(2, "0"));
			const name = document.createElement("strong");
			name.textContent = task.name;
			button.append(number, name);
			const selectTask = () => {
				selected = index;
				renderEditor();
				for(const card of elements.layer.children)
				{
					card.classList.toggle("selected", Number(card.dataset.task) === selected);
				}
			};
			scope.listen(button, "click", selectTask);
			scope.listen(button, "pointerdown", event => {
				if(event.button !== 0 || !event.isPrimary) return;
				selectTask();
				drag = { id: event.pointerId, index };
				button.setPointerCapture(event.pointerId);
			});
			scope.listen(button, "pointermove", event => {
				if(!drag || drag.id !== event.pointerId || drag.index !== index) return;
				edited();
				const box = elements.canvas.getBoundingClientRect();
				task.x = Math.max(.07, Math.min(.93, (event.clientX - box.left) / box.width));
				task.y = Math.max(.1, Math.min(.9, (event.clientY - box.top) / box.height));
				button.style.left = cardLeft(task);
				button.style.top = `${task.y * 100}%`;
				renderEdges();
			});
			scope.listen(button, "pointerup", () => { drag = null; });
			scope.listen(button, "pointercancel", () => { drag = null; });
			scope.listen(button, "lostpointercapture", () => { drag = null; });
			return button;
		}));
	};

	const renderSchedule = () => {
		elements.schedule.replaceChildren();
		const groups = byId("cycle-groups");
		groups.replaceChildren();
		groups.hidden = result?.kind !== "cycle";
		if(!result) return;
		for(const group of result.cyclicComponents)
		{
			const row = document.createElement("p");
			row.textContent = "Mutually dependent: " + group.map(vertex => tasks[vertex].name).join(", ");
			groups.append(row);
		}
		const values = [...result.vertices];
		elements.scheduleTitle.textContent = result.kind === "order" ? "Install order" : "One dependency cycle";
		values.forEach((vertex, index) => {
			const step = document.createElement("div");
			step.className = `schedule-step ${result.kind}`;
			const name = document.createElement("span");
			name.textContent = tasks[vertex].name;
			step.append(name);
			if(index + 1 < values.length || result.kind === "cycle")
			{
				const arrow = document.createElement("i");
				arrow.className = "schedule-arrow";
				arrow.textContent = "→";
				step.append(arrow);
			}
			elements.schedule.append(step);
		});
		if(result.kind === "cycle")
		{
			const close = document.createElement("div");
			close.className = "schedule-step cycle";
			const name = document.createElement("span");
			name.textContent = tasks[values[0]].name;
			close.append(name);
			elements.schedule.append(close);
		}
	};

	const renderControls = () => {
		if(addedEdge && !hasEdge(addedEdge)) addedEdge = null;
		const toggle = byId("cycle-preset");
		const chain = addedEdge ? null : longestChain();
		toggle.textContent = addedEdge ? "Remove added edge" : "Introduce a cycle";
		toggle.disabled = !addedEdge && !chain;
		status.say(notice
			|| (!toggle.disabled ? "" : edges.length ? "The graph already has a cycle, so Introduce a cycle is off."
				: "Introduce a cycle needs at least one dependency."));
	};

	// "Reset example" and "Random graph" replace the graph; the status line offers Undo until the next edit.
	const status = createUndoLine(root.querySelector(".graph-hint"), {
		listen: scope.listen
		, onDispose: scope.onDispose
		, restored: "Restored the previous graph."
		, restore: snapshot => {
			({ tasks, edges, selected, addedEdge } = snapshot);
			notice = "Restored the previous graph.";
			void solve();
		}
	});

	// An edit by hand ends the offer to undo a replacement and clears the last notice.
	const edited = () => {
		if(!status.canUndo() && !notice) return;
		status.edited();
		notice = "";
		renderControls();
	};

	const replaceGraph = (next, message) => {
		if(sameGraph(next))
		{
			if(!status.canUndo()) notice = "The graph is already the example.";
			renderControls();
			return;
		}
		status.replaced(message, copyGraph());
		({ tasks, edges, selected } = next);
		addedEdge = null;
		notice = message;
		void solve();
	};

	const render = () => {
		elements.taskCount.textContent = String(tasks.length);
		elements.edgeCount.textContent = String(edges.length);
		renderCards();
		renderEditor();
		renderSchedule();
		renderControls();
		scope.requestAnimationFrame(renderEdges);
	};

	const solve = async () => {
		const revision = ++solveRevision;
		const started = performance.now();
		try
		{
			const next = await analyzeDependencies({ nodes: tasks.map((_, index) => index), edges });
			if(revision !== solveRevision) return;
			result = next;
			elements.solveTime.textContent = `${(performance.now() - started).toFixed(2)} ms`;
			elements.verdict.classList.toggle("cycle", result.kind === "cycle");
			if(result.kind === "order")
			{
				elements.verdictTitle.textContent = "Every task can be scheduled.";
				elements.verdictCopy.textContent = `Lean returned a complete ${tasks.length}-task order `
					+ "that respects every dependency.";
			}
			else
			{
				const names = [...result.vertices].map(vertex => tasks[vertex].name);
				elements.verdictTitle.textContent = "Dependency cycle found.";
				elements.verdictCopy.textContent = `${names.join(" → ")} → ${names[0]} must be broken `
					+ "before the build can run.";
			}
			render();
		}
		catch(error)
		{
			if(!scope.active || revision !== solveRevision) return;
			result = null;
			render();
			elements.solveTime.textContent = "—";
			elements.verdictTitle.textContent = "The graph could not be checked.";
			elements.verdictCopy.textContent = error.message;
			console.error(error);
		}
	};

	scope.listen(elements.name, "input", () => {
		if(!tasks[selected]) return;
		edited();
		tasks[selected].name = elements.name.value || `Task ${selected + 1}`;
		renderCards();
		renderSchedule();
		scope.requestAnimationFrame(renderEdges);
	});
	scope.listen(byId("add-task"), "click", () => {
		const index = tasks.length;
		edited();
		tasks.push({ name: `Task ${index + 1}`, x: .5, y: .5 });
		selected = index;
		result = null;
		void solve();
	});
	scope.listen(byId("delete-task"), "click", () => {
		if(tasks.length <= 1) return;
		edited();
		tasks.splice(selected, 1);
		edges = edges.filter(([source, target]) => source !== selected && target !== selected)
			.map(([source, target]) => [source - Number(source > selected), target - Number(target > selected)]);
		addedEdge = addedEdge?.includes(selected) ? null : addedEdge?.map(vertex => vertex - Number(vertex > selected)) ?? null;
		selected = Math.min(selected, tasks.length - 1);
		void solve();
	});
	scope.listen(byId("healthy-preset"), "click", () => {
		replaceGraph({ tasks: healthyTasks(), edges: healthyEdges(), selected: 5 }, "Loaded the example graph.");
	});
	scope.listen(byId("cycle-preset"), "click", () => {
		if(addedEdge)
		{
			const [source, target] = addedEdge;
			edited();
			edges = edges.filter(edge => edge[0] !== source || edge[1] !== target);
			addedEdge = null;
			notice = `Removed ${tasks[source].name} → ${tasks[target].name}.`;
		}
		else
		{
			const chain = longestChain();
			if(!chain) return;
			const first = chain[0];
			const last = chain[chain.length - 1];
			edited();
			addedEdge = [last, first];
			edges.push([last, first]);
			selected = first;
			notice = `Added ${tasks[last].name} → ${tasks[first].name}. ${tasks[first].name} already had to run `
				+ `before ${tasks[last].name}, so no order can satisfy both.`;
		}
		void solve();
	});
	scope.listen(byId("new-graph"), "click", () => {
		const names = ["Parse", "Generate", "Compile", "Assets", "Tests", "Package", "Docs", "Deploy"];
		const next = {
			tasks: names.map((name, index) => ({ name, x: .1 + (index % 4) * .27, y: .25 + Math.floor(index / 4) * .5 }))
			, edges: []
			, selected: names.length - 1
		};
		for(let target = 1; target < names.length; target += 1)
		{
			for(let source = 0; source < target; source += 1)
			{
				if(Math.random() < .24) next.edges.push([source, target]);
			}
		}
		replaceGraph(next, "Loaded a random graph.");
	});

	scope.resizeObserver(() => scope.requestAnimationFrame(renderEdges)).observe(elements.canvas);

	const jsSort = ({ vertexCount, edges: inputEdges }) => {
		const indegree = new Uint32Array(vertexCount);
		const adjacent = Array.from({ length: vertexCount }, () => []);
		for(let index = 0; index < inputEdges.length; index += 2)
		{
			adjacent[inputEdges[index]].push(inputEdges[index + 1]);
			indegree[inputEdges[index + 1]] += 1;
		}
		const queue = new Uint32Array(vertexCount);
		let head = 0;
		let tail = 0;
		for(let vertex = 0; vertex < vertexCount; vertex += 1)
		{
			if(indegree[vertex] === 0) queue[tail++] = vertex;
		}
		while(head < tail)
		{
			const source = queue[head++];
			for(const target of adjacent[source]) if(--indegree[target] === 0) queue[tail++] = target;
		}
		return queue.slice(0, tail);
	};
	const validOrder = ({ vertexCount, edges: inputEdges }, order) => {
		if(order.length !== vertexCount || new Set(order).size !== vertexCount) return false;
		const positions = new Uint32Array(vertexCount);
		order.forEach((vertex, index) => { positions[vertex] = index; });
		for(let index = 0; index < inputEdges.length; index += 2)
		{
			if(positions[inputEdges[index]] >= positions[inputEdges[index + 1]]) return false;
		}
		return true;
	};
	const benchmarkRequest = (() => {
		const vertexCount = 512;
		const values = [];
		for(let target = 1; target < vertexCount; target += 1)
		{
			for(let offset = 1; offset <= 4 && offset <= target; offset += 1)
			{
				values.push(target - offset, target);
			}
		}
		return { vertexCount, edges: Uint32Array.from(values) };
	})();
	let preparedBenchmark;
	let benchmarkHandle;
	let benchmarkGeneration = 0;
	const prepareBenchmark = () => {
		const generation = benchmarkGeneration;
		preparedBenchmark ??= prepareSort(benchmarkRequest).then(solver => {
			if(generation !== benchmarkGeneration) solver.dispose();
			else benchmarkHandle = solver;
			return solver;
		});
		return preparedBenchmark;
	};
	scope.listen(globalThis, "pagehide", () => {
		drag = null;
		solveRevision++;
		benchmarkGeneration++;
		preparedBenchmark = undefined;
		benchmarkHandle?.dispose();
		benchmarkHandle = undefined;
	});
	scope.listen(globalThis, "pageshow", event => {
		if(event.persisted) void solve();
	});
	scope.benchmark({
		root: root.querySelector("#browser-benchmark")
		, prepare: prepareBenchmark
		, sample: async index => {
			let lean;
			let javascript;
			if(index % 2 === 0)
			{
				lean = measureSyncBenchmark(await prepareBenchmark());
				javascript = measureSyncBenchmark(() => jsSort(benchmarkRequest));
			}
			else
			{
				javascript = measureSyncBenchmark(() => jsSort(benchmarkRequest));
				lean = measureSyncBenchmark(await prepareBenchmark());
			}
			if(lean.result.kind !== "order" || !validOrder(benchmarkRequest, lean.result.vertices)
				|| !validOrder(benchmarkRequest, javascript.result)) {
				throw new Error("A benchmark solver returned an invalid order");
				}
			return { javascriptMs: javascript.milliseconds, leanMs: lean.milliseconds };
		}
		, summarize: ({ ratio, trialCount }) => `${trialCount} checked schedules agreed · 512 tasks · `
			+ `2038 dependencies · median paired cost ${ratio.toFixed(1)}×`
	});

	render();
	try
	{
		await ready();
		elements.runtime.textContent = "Lean/Wasm ready";
		await solve();
	}
	catch(error)
	{
		if(!scope.active) return;
		elements.runtime.textContent = "Lean/Wasm failed to load";
		console.error(error);
	}
};
