/** @file Paint cells and advance the board through the installed Lean package. */
import { step } from "./runtime.mjs";
import { width, height, patterns, seed } from "./scenario.mjs";

const size = 32;
const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
const patternButtons = Object.entries(patterns)
	.map(([key, [name]]) => `<button data-pattern="${key}">${name}</button>`).join("");

/**
 * Set up one board. The preview is the actual next generation, computed once.
 *
 * @param root Workbench container.
 * @param busy Keep the benchmark idle during playback and drawing.
 * @param signal Unmount signal.
 */
export function mount(root, busy, signal)
{
	root.innerHTML = `<div class="life">
	<div class="toolbar">
		<button class="primary" data-play>Play</button><button data-step>Step</button>
		<button data-reset>Restart</button><button data-clear>Clear</button>
		<label>Speed <input type="range" min="1" max="24" value="6"><span data-speed></span></label>
	</div>
	<div class="life-layout">
		<div class="life-field">
			<div class="life-counts">
				<span>Generation <strong data-tick></strong></span>
				<span>Alive <strong data-count></strong></span>
				<span>Births next <strong data-plus></strong></span>
				<span>Deaths next <strong data-minus></strong></span>
			</div>
			<canvas width="${width * size}" height="${height * size}" tabindex="0" role="application"
				aria-label="Life board, ${width} columns by ${height} rows. Use arrow keys to inspect and Space to toggle."
				aria-describedby="life-hint life-inspect"></canvas>
			<div class="life-key">
				<label><input type="checkbox" checked> Preview changes</label>
				<span><i></i> Alive</span><span data-birth><i>+</i> Born next</span><span data-death><i>−</i> Dies next</span>
			</div>
			<p id="life-hint">Click or drag to draw or erase. Editing pauses playback and sets a new starting board.</p>
		</div>
		<div class="life-side">
			<section class="surface">
				<h2>Patterns</h2>
				<div class="life-presets">${patternButtons}</div>
				<p data-note></p>
			</section>
			<section class="surface">
				<h2>Cell inspector</h2>
				<div class="life-detail">
					<div class="life-zoom" aria-hidden="true">${"<i></i>".repeat(9)}</div>
					<div id="life-inspect"><strong></strong><div data-neighbors></div><b></b></div>
				</div>
				<p>A dead cell comes to life with exactly three live neighbors. A live cell survives with two or three.</p>
				<p>Cells outside the board are always dead.</p>
			</section>
		</div>
	</div></div>`;
	const $ = selector => root.querySelector(selector);
	const canvas = $("canvas"), ctx = canvas.getContext("2d");
	const speed = $('input[type="range"]'), preview = $('input[type="checkbox"]');
	const tiles = root.querySelectorAll(".life-zoom i");
	let initial, cells, next, generation, pattern;
	let cursor, timer, drag;

	/** Show the neighborhood and the result already returned by Lean. */
	function inspect()
	{
		const x = cursor % width, y = Math.floor(cursor / width);
		let count = 0;
		tiles.forEach((tile, i) => {
			const col = x + i % 3 - 1, row = y + Math.floor(i / 3) - 1;
			const valid = inside(col, row);
			const live = valid && cells[row * width + col];
			if(i !== 4 && live) count++;
			tile.className = !valid ? "outside" : live ? "alive" : "";
		});
		$("#life-inspect strong").textContent = `Cell ${x + 1}, ${y + 1}`;
		$("[data-neighbors]").textContent = count + " live neighbor" + (count === 1 ? "" : "s");
		$("#life-inspect b").textContent = cells[cursor]
			? next[cursor] ? "Survives" : "Dies"
			: next[cursor] ? "Comes to life" : "Stays dead";
	}

	/** Paint current cells, optional forecasts, and the selected neighborhood. */
	function draw()
	{
		const show = preview.checked;
		ctx.fillStyle = "#09111f";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		for(let i = 0; i < cells.length; i++)
		{
			const x = i % width * size, y = Math.floor(i / width) * size;
			const change = show && cells[i] !== next[i];
			ctx.fillStyle = cells[i] ? change ? "#ff8b7b" : "#adf7b6" : change ? "#10283d" : "#15253b";
			ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
			if(change)
			{
				ctx.fillStyle = cells[i] ? "#09111f" : "#72d8ff";
				ctx.fillRect(x + 8, y + 14, 16, 4);
				if(!cells[i]) ctx.fillRect(x + 14, y + 8, 4, 16);
			}
		}
		const x = cursor % width * size, y = Math.floor(cursor / width) * size;
		ctx.strokeStyle = "#ffd36e";
		ctx.lineWidth = 2;
		ctx.strokeRect(x - size + 1, y - size + 1, size * 3 - 2, size * 3 - 2);
		ctx.lineWidth = 4;
		ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
		inspect();
	}

	/** Set the playback state without leaving timers running after unmount. */
	function pause()
	{
		clearInterval(timer);
		timer = undefined;
		$("[data-play]").textContent = "Play";
		busy(Boolean(drag));
	}

	/**
	 * Compute once per generation, never on hover or display changes.
	 *
	 * @param focusBirth Select a cell about to come to life on reset.
	 */
	function update(focusBirth = false)
	{
		next = step(width, height, cells);
		let alive = 0, births = 0, deaths = 0;
		for(let i = 0; i < cells.length; i++)
		{
			alive += cells[i];
			if(cells[i] !== next[i])
			{
				if(cells[i]) deaths++;
				else births++;
			}
		}
		if(focusBirth)
		{
			cursor = cells.findIndex((value, i) => !value && next[i]);
			if(cursor < 0) cursor = alive ? cells.indexOf(1) : 11 * width + 19;
		}
		$("[data-tick]").textContent = generation;
		$("[data-count]").textContent = alive;
		$("[data-plus]").textContent = "+" + births;
		$("[data-minus]").textContent = "−" + deaths;
		const stable = births + deaths === 0;
		if(stable && timer) pause();
		$("[data-play]").disabled = stable;
		$("[data-note]").textContent = stable
			? alive ? "This pattern is stable. A step leaves every cell unchanged." : "The board is empty. Draw a pattern or choose one above."
			: patterns[pattern]?.[1] ?? "Your pattern. Restart returns to the last board you drew.";
		draw();
	}

	/** Advance without modifying any cells in the previous generation. */
	function advance()
	{
		generation++;
		cells = next;
		update();
	}
	/** Start playback or adjust the current speed. */
	function play()
	{
		clearInterval(timer);
		timer = setInterval(advance, 1000 / Number(speed.value));
		$("[data-play]").textContent = "Pause";
		busy(true);
	}
	/** Restore the most recent seed, including a random or drawn one. */
	function reset()
	{
		pause();
		cells = initial.slice();
		generation = 0;
		update(true);
	}
	const buttons = root.querySelectorAll("[data-pattern]");
	const select = name => {
		pattern = name;
		for(const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.pattern === name));
	};
	const load = name => {
		select(name);
		initial = seed(name, step);
		reset();
	};
	for(const button of buttons) button.onclick = () => load(button.dataset.pattern);
	$("[data-reset]").onclick = reset;
	$("[data-clear]").onclick = () => load("blank");
	$("[data-step]").onclick = () => { pause(); advance(); };
	$("[data-play]").onclick = () => timer ? pause() : play();
	speed.oninput = () => {
		$("[data-speed]").textContent = speed.value + " / s";
		if(timer) play();
	};
	preview.onchange = draw;

	/**
	 * Paint an unbroken line, keeping the first cell’s draw/erase mode.
	 *
	 * @param from Previous cell index.
	 * @param to Next cell index.
	 * @param value Binary brush value.
	 */
	function paint(from, to, value)
	{
		pause();
		const x = from % width, y = Math.floor(from / width);
		const dx = to % width - x, dy = Math.floor(to / width) - y;
		const distance = Math.max(1, Math.abs(dx), Math.abs(dy));
		for(let i = 0; i <= distance; i++)
			cells[Math.round(y + dy * i / distance) * width + Math.round(x + dx * i / distance)] = value;
		cursor = to;
		select("custom");
		initial = cells.slice();
		generation = 0;
		update();
	}
	const hit = event => {
		const box = canvas.getBoundingClientRect();
		const x = Math.floor((event.clientX - box.left) * width / box.width);
		const y = Math.floor((event.clientY - box.top) * height / box.height);
		return inside(x, y) ? y * width + x : -1;
	};
	canvas.onpointerdown = event => {
		const index = hit(event);
		if(event.button !== 0 || drag || index < 0) return;
		canvas.setPointerCapture(event.pointerId);
		drag = { id: event.pointerId, value: 1 - cells[index] };
		paint(index, index, drag.value);
	};
	canvas.onpointermove = event => {
		const index = hit(event);
		if(index < 0 || index === cursor) return;
		if(!drag)
		{
			cursor = index;
			draw();
		}
		else if(drag.id === event.pointerId) paint(cursor, index, drag.value);
	};
	canvas.onlostpointercapture = event => {
		if(drag?.id !== event.pointerId) return;
		drag = undefined;
		busy(Boolean(timer));
	};
	canvas.onkeydown = event => {
		if(drag) return;
		if(event.key === " " || event.key === "Enter")
		{
			event.preventDefault();
			if(!event.repeat) paint(cursor, cursor, 1 - cells[cursor]);
		}
		else if(Object.hasOwn(directions, event.key))
		{
			event.preventDefault();
			const [dx, dy] = directions[event.key];
			if(inside(cursor % width + dx, Math.floor(cursor / width) + dy)) cursor += dy * width + dx;
			draw();
		}
	};
	globalThis.document.addEventListener("visibilitychange", () => {
		if(globalThis.document.hidden) pause();
	}, { signal });
	speed.oninput();
	load("pulsars");
	return () => clearInterval(timer);
}
