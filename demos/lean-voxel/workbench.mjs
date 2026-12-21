/** @file Isometric beam and an editable horizontal slice. */
import { trace } from "./runtime.mjs";
import { pack, unpack } from "./reference.mjs";
import { createUndoLine } from "../shared/undo-line.mjs";

/**
 * Attach controls and own the lifetime of the live simulation.
 *
 * @param root Workbench container.
 * @param busy Benchmark activity notifier.
 */
export function mount(root, busy)
{
	root.innerHTML = `<div class="toolbar"><button class="primary" data-play>Replay</button><button data-step>Step</button>
 <button data-reset>Reset</button><button data-clear>Clear walls</button><button data-tie>Corner-crossing example</button></div>
 <div class="split"><div class="surface"><h2>Exact traversal</h2><svg viewBox="0 0 520 365" aria-label="Isometric laser path"></svg>
 <output></output></div><div class="surface"><div class="toolbar"><select aria-label="Edit tool"><option>Wall</option><option>Emitter</option><option>Target</option></select>
 <label>Layer <input type="range" min="0" max="3" value="1"><b>1</b></label></div>
 <div class="grid" style="display:grid;grid-template-columns:repeat(10,1fr);gap:3px;touch-action:none"></div>
 <p>Click or drag across a layer. E = emitter, T = target. Blue cells cross the beam; gold dots are fixed samples.</p></div></div>
 <div class="track"><strong></strong><p class="hint">The sampler takes six readings along the same segment. The exact iterator stops at the first solid voxel.</p></div>`;
	const $ = (s) => root.querySelector(s)
		,grid = $(".grid");
	let a, b, walls, route, limit, timer, drawing;
	const layer = () => +$("input").value;
	const scene = () => ({ a: [...a], b: [...b], walls: new Set(walls), layer: layer() });
	// Reset, Clear walls, and the example replace the reader's beam and walls; Undo brings them back.
	const undo = createUndoLine($(".toolbar"), {
		position: "afterend"
		, restored: "Restored the previous beam and walls."
		, restore: (before) => {
			stop();
			({ a, b, walls } = before);
			$("input").value = before.layer;
			update();
		}
	});
	const project = ([x, y, z]) => [235 + (x - y) * 25, 116 + (x + y) * 12 - z * 23];
	/** Stop playback and release the benchmark scheduler. */
	function stop()
	{
		clearInterval(timer);
		timer = null;
		busy(false);
		$("[data-play]").textContent = "Replay";
	}
	/** Consume the iterator through the first obstruction. */
	function update()
	{
		route = [];
		for(const id of trace(...a, ...b))
		{
			route.push(id);
			if(walls.has(id)) break;
		}
		limit = route.length;
		draw();
	}
	/** Paint the current scene and selection. */
	function draw()
	{
		const samples = Array.from({ length: 6 }, (_, i) =>
			pack(a.map((v, j) => Math.round(v + ((b[j] - v) * i) / 5))),
		);
		const exact = route.find((x) => walls.has(x))
			,approx = samples.find((x) => walls.has(x));
		const shown = route.slice(0, limit);
		const diamond = (x, y, color) =>
			'<path d="M' + x + " " + (y - 12) + 'l25 12 -25 12 -25 -12Z" stroke="#2c4057" fill="' + color + '"/>';
		let svg = "";
		for(let j = 0; j < 80; j++)
		{
			const [x, y] = project([j % 10, Math.floor(j / 10), 0]);
			svg += diamond(x, y + 12, "#15253b");
		}
		for(const id of [...walls].sort((x, y) => project(unpack(x))[1] - project(unpack(y))[1]))
		{
			const [x, y] = project(unpack(id));
			svg
				+= '<path d="M'
				+ (x - 25)
				+ " "
				+ (y - 11)
				+ 'l25 12 25 -12v23l-25 12 -25 -12Z" fill="#586a82"/>'
				+ diamond(x, y - 11, id === exact ? "#ff8b7b" : "#7b8fa6");
		}
		const line = shown.map((id) => project(unpack(id)).join(",")).join(" ");
		svg += '<polyline points="' + line + '" fill="none" stroke="#a6e9ff" stroke-width="4"/>';
		for(const id of shown)
		{
			const [x, y] = project(unpack(id));
			svg += '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#a6e9ff"/>';
		}
		for(const [idx, point] of [a, b].entries())
		{
			const [x, y] = project(point);
			svg
				+= '<circle cx="'
				+ x
				+ '" cy="'
				+ y
				+ '" r="12" fill="'
				+ (idx ? "#ffd36e" : "#adf7b6")
				+ '"/><text x="'
				+ x
				+ '" y="'
				+ (y + 5)
				+ '" text-anchor="middle" font-weight="bold">'
				+ (idx ? "T" : "E")
				+ "</text>";
		}
		$("svg").innerHTML = svg;
		$("b").textContent = layer();
		Array.from(grid.children).forEach((btn, i) => {
			const xyz = [i % 10, Math.floor(i / 10), layer()]
				,id = pack(xyz);
			btn.textContent
				= id === pack(a) ? "E" : id === pack(b) ? "T" : samples.includes(id) ? "●" : walls.has(id) ? "■" : "";
			btn.style.background
				= id === exact ? "#86443f" : walls.has(id) ? "#586a82" : shown.includes(id) ? "#2a5f7d" : "#15253b";
			btn.style.color = samples.includes(id) ? "#ffd36e" : "white";
			btn.setAttribute("aria-label", "Voxel " + xyz + (walls.has(id) ? " solid" : ""));
		});
		$("output").textContent
			= "Visit " + limit + " / " + route.length + " · (" + unpack(route[limit - 1]).join(", ") + ")";
		const describe = (id) => (id === undefined ? "clear" : "hit (" + unpack(id).join(", ") + ")");
		$("strong").textContent
			= "Exact: "
			+ describe(exact)
			+ " · Fixed step: "
			+ describe(approx)
			+ (exact !== approx ? " · Missed first wall" : "");
	}
	/** Restore the opening scene. */
	function reset()
	{
		stop();
		a = [0, 0, 0];
		b = [9, 7, 3];
		walls = new Set([pack([3, 2, 1]), pack([1, 5, 0]), pack([7, 2, 0])]);
		$("input").value = 1;
		update();
	}
	/**
	 * Apply an edit on the selected horizontal slice.
	 *
	 * @param i Index.
	 * @param first Initial stroke event.
	 */
	function change(i, first)
	{
		const xyz = [i % 10, Math.floor(i / 10), layer()]
			,id = pack(xyz);
		stop();
		undo.edited();
		if($("select").selectedIndex)
		{
			const start = $("select").selectedIndex === 1;
			if(id === pack(start ? b : a)) return;
			walls.delete(id);
			if(start) a = xyz;
			else b = xyz;
		} else
		{
			if(first) drawing = !walls.has(id);
			if(id === pack(a) || id === pack(b)) return;
			if(drawing) walls.add(id);
			else walls.delete(id);
		}
		update();
	}
	for(let i = 0; i < 80; i++)
	{
		const btn = document.createElement("button");
		btn.style.cssText = "padding:0;aspect-ratio:1;border-radius:3px";
		btn.onpointerdown = (e) => {
			if(e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
			change(i, true);
		};
		btn.onpointerenter = (e) => {
			if(e.buttons === 1) change(i, false);
		};
		btn.onclick = (e) => {
			if(!e.detail) change(i, true);
		};
		grid.append(btn);
	}
	$("input").oninput = draw;
	$("[data-clear]").onclick = () => {
		undo.replaced("Cleared every wall.", scene());
		stop();
		walls.clear();
		update();
	};
	$("[data-reset]").onclick = () => {
		undo.replaced("Reset the beam and walls to the start.", scene());
		reset();
	};
	$("[data-tie]").onclick = () => {
		undo.replaced("Loaded the corner-crossing example.", scene());
		stop();
		a = [0, 0, 1];
		b = [7, 7, 1];
		walls = new Set([pack([3, 2, 1])]);
		$("input").value = 1;
		update();
	};
	$("[data-step]").onclick = () => {
		stop();
		limit = (limit % route.length) + 1;
		draw();
	};
	$("[data-play]").onclick = () => {
		if(timer)
		{
			stop();
			return;
		}
		if(limit === route.length) limit = 1;
		busy(true);
		draw();
		$("[data-play]").textContent = "Pause";
		timer = setInterval(() => {
			limit++;
			draw();
			if(limit === route.length) stop();
		}, 230);
	};
	reset();
	return stop;
}
