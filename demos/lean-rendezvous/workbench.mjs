/** @file Compare actual placements, with one atlas decode for all previews. */
import { library, place, score } from "./runtime.mjs";
import { mix } from "./reference.mjs";
import { createUndoLine } from "../shared/undo-line.mjs";

/**
 * Attach controls and own the lifetime of the live simulation.
 *
 * @param root Workbench container.
 * @param busy Benchmark activity notifier.
 * @param signal Unmount signal.
 */
export async function mount(root, busy, signal)
{
	const response = await fetch(new URL("images.bin", import.meta.url), { signal });
	if(!response.ok) throw Error("Cannot load photo collection");
	const data = await response.arrayBuffer()
		,view = new DataView(data);
	let pos = 1025 * 4;
	const files = Array.from({ length: 1025 }, (_, i) => {
		const length = view.getUint32(i * 4);
		const blob = new Blob([data.slice(pos, pos + length)], { type: "image/png" });
		pos += length;
		return blob;
	});
	const atlas = await createImageBitmap(files.shift());
	if(signal.aborted)
	{
		atlas.close();
		return;
	}
	const ids = files.map((_, i) => i)
		,lib = library(ids);
	const colors = ["#72d8ff", "#ffd36e", "#adf7b6", "#d6bcff", "#ff8b7b"];
	let drives = [0, 1, 2, 3]
		,selected = 0
		,raf
		,link;
	root.innerHTML
		= '<div class="toolbar"><strong>Virtual drives</strong>'
		+ colors.map((c, i) => '<button data-d="' + i + '"></button>').join("")
		+ '<button data-reset>Reset</button></div><div class="split">'
		+ ["Modulo", "Rendezvous"]
			.map(
				(title) =>
					'<div class="surface"><h2>'
					+ title
					+ '</h2><div class="stat"></div><p class="bytes"></p><canvas aria-label="'
					+ title
					+ ' file placement"></canvas><div class="row counts"></div></div>',
			)
			.join("")
		+ '</div><div class="row track"><img width="64" height="64" style="image-rendering:pixelated" alt="Selected landscape"><label>Inspect file <input type="number" min="1" max="1024" value="1"></label><a download>Download PNG</a><span class="detail"></span></div><p class="hint">Each thumbnail is one file. Click a photo to see its winning score. Bytes count reassigned PNGs, not disk traffic.</p>';
	const $ = (s) => root.querySelector(s)
		,panels = [...root.querySelectorAll(".surface")];
	/** Assign canvas positions within each virtual drive. */
	function layout()
	{
		const owners = place({ library: lib, first: drives[0], others: drives.slice(1) });
		return [ids.map((i) => drives[mix(i) % drives.length]), owners.map((o) => o.owner)].map((arr) => {
			const counts = colors.map(() => 0);
			return arr.map((d) => {
				const j = counts[d]++;
				return { d, x: d * 13 + (j % 12), y: Math.floor(j / 12) };
			});
		});
	}
	// Reset brings back the four starting drives; Undo restores the reader's choice.
	const undo = createUndoLine($(".toolbar"), {
		position: "afterend"
		, restored: "Restored the previous drives."
		, restore: (before) => {
			drives = before;
			previous = current;
			current = layout();
			render(true);
		}
	});
	let current = layout()
		,previous = current;
	/** Expose the selected PNG and the exact winning score. */
	function inspect()
	{
		URL.revokeObjectURL(link);
		link = URL.createObjectURL(files[selected]);
		$("img").src = link;
		$("a").href = link;
		$("a").download = "landscape-" + (selected + 1) + ".png";
		$("input").value = selected + 1;
		const d = current[1][selected].d;
		$(".detail").textContent
			= files[selected].size
			+ " bytes · Modulo → "
			+ (current[0][selected].d + 1)
			+ " · Rendezvous → "
			+ (d + 1)
			+ " · Score "
			+ score(selected, d);
	}
	/**
	 * Paint the current scene and selection.
	 *
	 * @param t Animation fraction.
	 */
	function draw(t)
	{
		panels.forEach((panel, j) => {
			const canvas = panel.querySelector("canvas")
				,ctx = canvas.getContext("2d");
			ctx.imageSmoothingEnabled = false;
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			current[j].forEach(({ x, y, d }, i) => {
				const old = previous[j][i]
					,px = (old.x + (x - old.x) * t) * 16
					,py = (old.y + (y - old.y) * t) * 16;
				ctx.drawImage(atlas, (i % 32) * 32, (i >> 5) * 32, 32, 32, px, py, 15, 15);
				if(i === selected || old.d !== d)
{
					ctx.strokeStyle = i === selected ? "white" : colors[d];
					ctx.lineWidth = i === selected ? 4 : 1;
					ctx.strokeRect(px, py, 15, 15);
}
			});
		});
	}
	/**
	 * Synchronize the canvas and history controls.
	 *
	 * @param animate Play the transition.
	 */
	function render(animate)
	{
		cancelAnimationFrame(raf);
		inspect();
		root.querySelectorAll("[data-d]").forEach((btn, d) => {
			const on = drives.includes(d);
			btn.setAttribute("aria-pressed", on);
			btn.textContent = (on ? "− Remove " : "+ Add ") + (d + 1);
			btn.disabled = on && drives.length === 3;
		});
		undo.say(drives.length === 3 ? "Three drives is the minimum here, so each drive's files fit on screen." : "");
		const height
			= 16 * (1 + Math.max(...current.flat().map((p) => p.y), ...previous.flat().map((p) => p.y), 23));
		panels.forEach((panel, j) => {
			const changed = ids.filter((i) => current[j][i].d !== previous[j][i].d);
			panel.querySelector(".stat").textContent = animate
				? changed.length + " moved · " + (changed.length / 10.24).toFixed(1) + "%"
				: "1,024 files";
			panel.querySelector(".bytes").textContent = animate
				? changed.reduce((n, i) => n + files[i].size, 0).toLocaleString() + " bytes reassigned"
				: "Add or remove a drive to compare";
			panel.querySelector(".counts").innerHTML = colors
				.map(
					(c, d) =>
						'<span style="color:'
						+ c
						+ '">'
						+ (d + 1)
						+ ": "
						+ current[j].filter((p) => p.d === d).length
						+ "</span>",
				)
				.join("");
			const canvas = panel.querySelector("canvas");
			canvas.width = 1024;
			canvas.height = height;
			canvas.onclick = (e) => {
				const x = Math.floor((e.offsetX * 64) / canvas.clientWidth)
					,y = Math.floor((e.offsetY * height) / canvas.clientHeight / 16);
				const i = current[j].findIndex((p) => p.x === x && p.y === y);
				if(i >= 0)
{
					selected = i;
					inspect();
					draw(1);
}
			};
		});
		const start = performance.now();
		/**
		 * Advance the scene by one frame.
		 *
		 * @param now Animation timestamp.
		 */
		function step(now)
		{
			const t = Math.min(1, (now - start) / 440);
			draw(t);
			if(t < 1) raf = requestAnimationFrame(step);
			else busy(false);
		}
		if(animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
		{
			busy(true);
			raf = requestAnimationFrame(step);
		} else
		{
			draw(1);
			busy(false);
		}
	}
	$("input").onchange = (e) => {
		selected = Math.max(0, Math.min(1023, Math.trunc(+e.target.value) - 1));
		inspect();
		draw(1);
	};
	$(".toolbar").onclick = (e) => {
		const btn = e.target.closest("button");
		if(!btn) return;
		const id = Number(btn.dataset.d);
		const before = [...drives];
		drives = Number.isNaN(id)
			? [0, 1, 2, 3]
			: drives.includes(id)
				? drives.filter((d) => d !== id)
				: [...drives, id].sort();
		if(before.join() === drives.join()) return;
		if(!Number.isNaN(id)) undo.edited();
		previous = current;
		current = layout();
		render(true);
		if(Number.isNaN(id)) undo.replaced("Back to the four starting drives.", before);
	};
	render(false);
	return () => {
		cancelAnimationFrame(raf);
		lib.dispose();
		atlas.close();
		URL.revokeObjectURL(link);
	};
}
