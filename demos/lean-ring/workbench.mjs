/** @file Fixed-step playground. The only stored history is the Lean buffer. */
import { create, push, read, edit } from "./runtime.mjs";
import { createUndoLine } from "../shared/undo-line.mjs";

/**
 * Attach controls and own the lifetime of the live simulation.
 *
 * @param root Workbench container.
 * @param busy Benchmark activity notifier.
 * @param signal Unmount signal.
 */
export function mount(root, busy, signal)
{
	root.innerHTML = `<div class="toolbar"><button class="primary" data-run>Play</button><button data-step>Step</button>
 <button data-add>Launch ball</button><button data-wall aria-pressed="false">Edit obstacles</button>
 <label>Capacity <select><option>24</option><option selected>60</option><option>120</option></select></label><button data-reset>Reset</button></div>
 <div class="split"><div class="surface"><canvas tabindex="0" aria-label="Playfield. Move with arrow keys. Enter adds a ball or toggles an obstacle." width="600" height="340"></canvas>
 <p class="field-hint">Click the playfield to launch a ball.</p></div>
 <div class="surface"><h2>History slots</h2><canvas width="500" height="250" aria-label="Circular buffer"></canvas>
 <div class="row"><b>Mint: newest</b><span style="color:#ffd36e">Gold: selected</span><span>Blue: retained</span></div></div></div>
 <div class="track"><div class="row"><strong></strong><output></output></div><input class="wide" aria-label="Rewind" type="range" min="0" max="0" value="0"><p class="hint">Oldest → newest. Playing or editing from the past replaces the future.</p></div>`;
	const $ = (s) => root.querySelector(s)
		,[field, wheel] = root.querySelectorAll("canvas");
	const slider = $("input");
	let capacity = 60
		,buffer = create(capacity)
		,age = 0
		,state
		,block = false
		,timer;
	const replace = (next) => {
		buffer.state.dispose();
		buffer = next;
	};
	/** Synchronize the canvas and history controls. */
	function render()
	{
		const c = field.getContext("2d");
		c.fillStyle = "#09111f";
		c.fillRect(0, 0, 600, 340);
		c.fillStyle = "#213148";
		for(let x = 10; x < 600; x += 20) for(let y = 10; y < 340; y += 20) c.fillRect(x, y, 2, 2);
		c.fillStyle = "#586a82";
		for(const [x, y] of state.walls) c.fillRect(x - 32, y - 9, 64, 18);
		for(const { x, y, id } of state.balls)
		{
			c.fillStyle = ["#72d8ff", "#ffd36e", "#adf7b6", "#c6a0ff"][id % 4];
			c.beginPath();
			c.arc(x, y, 10, 0, 2 * Math.PI);
			c.fill();
		}
		const ctx = wheel.getContext("2d");
		ctx.clearRect(0, 0, 500, 250);
		for(let i = 0; i < capacity; i++)
		{
			const a = (i - buffer.head + capacity) % capacity;
			ctx.strokeStyle = a === age ? "#ffd36e" : !a ? "#adf7b6" : a < buffer.size ? "#3d89a8" : "#213148";
			ctx.lineWidth = a === age ? 32 : 23;
			ctx.beginPath();
			ctx.arc(
				250,
				124,
				100,
				((i - 0.46) * Math.PI * 2) / capacity - 1.571,
				((i + 0.46) * Math.PI * 2) / capacity - 1.571,
			);
			ctx.stroke();
		}
		ctx.textAlign = "center";
		ctx.fillStyle = "#edf7ff";
		ctx.font = "bold 28px system-ui";
		ctx.fillText(buffer.size + " / " + capacity, 250, 123);
		ctx.font = "16px system-ui";
		ctx.fillText("Head " + buffer.head, 250, 151);
		slider.max = buffer.size - 1;
		slider.value = buffer.size - 1 - age;
		$("strong").textContent = "Frame " + state.tick;
		$("output").textContent = age ? age + " snapshots back" : "Live edge";
	}
	/** Discard future snapshots when editing the past. */
	function branch()
	{
		if(age)
		{
			replace(edit(buffer.state, age, capacity));
			age = 0;
		}
	}
	/** Append one serialized world snapshot to the Lean history. */
	function save()
	{
		branch();
		replace(push(buffer.state, JSON.stringify(state)));
		render();
	}
	/** Advance the scene by one frame. */
	function step()
	{
		state.tick++;
		for(const b of state.balls)
		{
			b.x += b.vx;
			b.y += b.vy;
			if(b.x < 10 || b.x > 590)
			{
				b.vx *= -1;
				b.x = Math.min(590, Math.max(10, b.x));
			}
			if(b.y < 10 || b.y > 330)
			{
				b.vy *= -1;
				b.y = Math.min(330, Math.max(10, b.y));
			}
			for(const [x, y] of state.walls)
				if(Math.abs(x - b.x) < 42 && Math.abs(y - b.y) < 19)
				{
					if(Math.abs(b.x - b.vx - x) >= 42) b.vx *= -1;
					else b.vy *= -1;
				}
		}
		save();
	}
	/**
	 * Toggle fixed-step playback.
	 *
	 * @param on Playback enabled.
	 */
	function play(on)
	{
		clearInterval(timer);
		timer = on ? setInterval(step, 50) : null;
		$("[data-run]").textContent = on ? "Pause" : "Play";
		busy(on);
	}
	/** Restore the opening scene. */
	function reset()
	{
		play(false);
		age = 0;
		replace(create(capacity));
		state = {
			tick: 0
			, next: 2
			, balls: [
				{ id: 0, x: 70, y: 60, vx: 8, vy: 4 }
				, { id: 1, x: 500, y: 290, vx: -6, vy: -7 }
			]
			, walls: [[300, 170]]
		};
		save();
		for(let i = 0; i < 32; i++) step();
	}
	/**
	 * Launch a new ball with a stable identifier.
	 *
	 * @param x Input value.
	 * @param y Vertical position.
	 */
	function add(x, y)
	{
		undo.edited();
		const id = state.next++;
		if(state.balls.length >= 32) state.balls.shift();
		state.balls.push({ id, x, y, vx: 5 + (id % 6), vy: id % 2 ? 5 : -4 });
		save();
	}
	$("[data-run]").onclick = () => play(!timer);
	$("[data-step]").onclick = () => {
		play(false);
		step();
	};
	$("[data-add]").onclick = () => add(40, 40 + ((state.next * 57) % 250));
	$("[data-wall]").onclick = (e) => {
		block = !block;
		e.target.setAttribute("aria-pressed", block);
		$(".field-hint").textContent = block
			? "Click the playfield to add an obstacle, or click one to remove it."
			: "Click the playfield to launch a ball.";
		if(block) play(false);
	};
	// Reset starts a new recording; Undo brings back every recorded frame.
	const recording = () => {
		const frames = [];
		for(let i = buffer.size - 1; i >= 0; i--) frames.push(read(buffer.state, i).value);
		return { capacity, age, state: JSON.parse(JSON.stringify(state)), frames };
	};
	const undo = createUndoLine($(".toolbar"), {
		position: "afterend"
		, restored: "Restored the previous recording."
		, restore: (before) => {
			play(false);
			capacity = before.capacity;
			$("select").value = String(capacity);
			replace(create(capacity));
			for(const frame of before.frames) replace(push(buffer.state, frame));
			age = before.age;
			state = before.state;
			render();
		}
	});
	$("[data-reset]").onclick = () => {
		undo.replaced("Started a new recording.", recording());
		reset();
	};
	let cursorX = 300, cursorY = 170;
	field.onclick = (e) => {
		const x = e.detail ? Math.round((e.offsetX * 600) / field.clientWidth) : cursorX
			,y = e.detail ? Math.round((e.offsetY * 340) / field.clientHeight) : cursorY;
		if(!block) return add(x, y);
		undo.edited();
		const i = state.walls.findIndex(([a, b]) => Math.abs(x - a) < 32 && Math.abs(y - b) < 12);
		if(i >= 0) state.walls.splice(i, 1);
		else state.walls.push([x, y]);
		save();
	};
	field.onkeydown = (e) => {
		if(e.key === "Enter") field.click();
		if(!e.key.startsWith("Arrow")) return;
		e.preventDefault();
		play(false);
		cursorX = Math.max(10, Math.min(590, cursorX + (e.key === "ArrowLeft" ? -10 : e.key === "ArrowRight" ? 10 : 0)));
		cursorY = Math.max(10, Math.min(330, cursorY + (e.key === "ArrowUp" ? -10 : e.key === "ArrowDown" ? 10 : 0)));
		render();
		const pen = field.getContext("2d");
		pen.strokeStyle = "#ffd36e";
		pen.strokeRect(cursorX - 9, cursorY - 9, 18, 18);
	};
	slider.oninput = () => {
		play(false);
		age = buffer.size - 1 - Number(slider.value);
		state = JSON.parse(read(buffer.state, age).value);
		render();
	};
	$("select").onchange = (e) => {
		undo.edited();
		branch();
		capacity = Number(e.target.value);
		replace(edit(buffer.state, 0, capacity));
		render();
	};
	document.addEventListener(
		"visibilitychange",
		() => {
			if(document.hidden) play(false);
		},
		{ signal },
	);
	reset();
	return () => {
		clearInterval(timer);
		buffer.state.dispose();
	};
}
