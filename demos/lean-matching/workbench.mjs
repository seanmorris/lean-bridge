/** @file Explore greedy assignments, augmenting paths and a tight cover. */
import { check, graph, solve } from "./runtime.mjs";
import { propose } from "./reference.mjs";
import { createUndoLine } from "../shared/undo-line.mjs";
const flights = ["LB 12", "LB 27", "LB 34", "LB 48", "LB 59"];
const needs = [0, 1, 2, 1, 3]
	,offers = [3, 1, 2, 1, 0];
const labels = ["Standard", "Wide", "Customs", "Wide + customs"];

/**
 * Attach controls and own the lifetime of the live simulation.
 *
 * @param root Workbench container.
 * @param busy Benchmark activity notifier.
 */
export function mount(root, busy)
{
	root.innerHTML = `<div class="toolbar"><button class="primary" data-solve>Find a better arrangement</button><button data-greedy>First free gate</button><button data-clear>Clear</button><label><input type="checkbox"> Close gate A</label></div>
 <div class="surface" style="position:relative"><div class="row" style="justify-content:space-between"><strong>Aircraft</strong><strong>Gates</strong></div>
 <div style="display:grid;grid-template-columns:32% 36% 32%;align-items:stretch"><div class="planes"></div><svg viewBox="0 0 300 500" preserveAspectRatio="none" style="height:390px"></svg><div class="gates"></div></div></div>
 <div class="track"><div class="stat"></div><output aria-live="polite"></output></div>
 <p>Choose a flight, then a compatible gate. Select its current gate to release it. Blue lines show options; mint lines show assignments. Gold borders mark the minimum cover after solving.</p>
 <section class="surface" aria-label="Independent certificate check">
 <h2>Can we trust another scheduler?</h2>
 <p>JavaScript proposes an assignment and marks enough flights or gates to touch every option. Each marked endpoint can serve only one pair. If the counts match, the assignment is as large as possible.</p>
 <div class="row"><label>Proposal <select data-proposal>
 <option value="original">As computed</option>
 <option value="double">Double-book a gate</option>
 <option value="invalid">Assign an incompatible gate</option>
 <option value="cover">Remove a cover mark</option>
 <option value="short">Drop one pair</option>
 </select></label>
 <button data-check>Check with Lean</button>
 <button data-fallback hidden>Recompute with Lean</button></div>
 <p data-verdict role="status">Only accepted proposals replace the board.</p>
 </section>`;
	const $ = (s) => root.querySelector(s);
	let edges
		,g
		,selected = 0
		,pairs = []
		,certificate
		,timer;
	const closed = () => $("input").checked;
	const assignment = () => ({ pairs: pairs.map((p) => ({ ...p })), selected });
	// First free gate, Clear, and Lean's reassignment replace the reader's assignment; Undo brings it back.
	const undo = createUndoLine($("output"), {
		text: $("output")
		, restored: "Restored the previous assignment."
		, restore: (before) => {
			stop();
			pairs = before.pairs;
			selected = before.selected;
			paint("Restored the previous assignment.");
		}
	});
	/** Stop playback and release the benchmark scheduler. */
	function stop()
	{
		clearInterval(timer);
		busy(false);
		certificate = null;
		resetVerdict();
	}
	/** Never leave a previous verdict attached to an edited problem. */
	function resetVerdict()
	{
		$("[data-fallback]").hidden = true;
		$("[data-verdict]").textContent = "Only accepted proposals replace the board.";
	}
	/**
	 * Label the graph vertices and mark the optimal cover.
	 *
	 * @param left Whether to show aircraft.
	 */
	function buttons(left)
	{
		return flights
			.map((name, i) => {
				const marked = (left ? certificate?.left : certificate?.right)?.includes(i);
				return (
					'<button style="width:100%;padding:3px;height:78px;display:block;border:'
					+ (marked ? "3px solid #ffd36e" : "1px solid #586a82")
					+ '" data-id="'
					+ i
					+ '" '
					+ (left
						? 'draggable="true" aria-pressed="' + (selected === i) + '"'
						: i === 0 && closed()
							? "disabled"
							: "")
					+ ">"
					+ (left ? "✈ " + name : "Gate " + String.fromCharCode(65 + i))
					+ "<br><small>"
					+ (!left && !i && closed() ? "Closed" : labels[(left ? needs : offers)[i]])
					+ "</small></button>"
				);
			})
			.join("");
	}
	/**
	 * Refresh the current selection and statistics.
	 *
	 * @param message Status text.
	 */
	function paint(message)
	{
		const focus = root.contains(document.activeElement) ? document.activeElement : null;
		const parent = focus?.parentElement;
		$(".planes").innerHTML = buttons(true);
		$(".gates").innerHTML = buttons(false);
		if(focus?.dataset.id) parent.querySelector(`[data-id="${focus.dataset.id}"]`).focus({preventScroll: true});
		$("svg").innerHTML = [...edges, ...pairs]
			.map(({ left, right }, i) => {
				const match = i >= edges.length
					,active = left === selected;
				return (
					'<path d="M0 '
					+ (50 + 100 * left)
					+ " C140 "
					+ (50 + 100 * left)
					+ " 160 "
					+ (50 + 100 * right)
					+ " 300 "
					+ (50 + 100 * right)
					+ '" stroke="'
					+ (match ? "#adf7b6" : active ? "#72d8ff" : "#2c4057")
					+ '" stroke-width="'
					+ (match ? 6 : active ? 3 : 1.5)
					+ '" fill="none"/>'
				);
			})
			.join("");
		$(".stat").textContent = pairs.length + " of 5 parked" + (certificate ? " · Maximum reached" : "");
		$("output").textContent = message;
	}
	/** Rebuild the compatibility graph for the current state of gate A. */
	function rebuild()
	{
		g?.dispose();
		edges = needs.flatMap((n, left) =>
			offers.flatMap((o, right) => ((n & o) === n && (right || !closed()) ? [{ left, right }] : [])),
		);
		g = graph(edges);
	}
	/**
	 * Open a new compatibility graph and reset the assignment.
	 *
	 * @param greedy Start with the first free gate.
	 */
	function preset(greedy)
	{
		stop();
		rebuild();
		pairs = [];
		if(greedy)
			for(const e of edges) if(!pairs.some((p) => p.left === e.left || p.right === e.right)) pairs.push(e);
		selected = needs.findIndex((_, i) => !pairs.some((e) => e.left === i));
		const waiting = flights.filter((_, i) => !pairs.some((e) => e.left === i));
		paint(
			greedy
				? "First free gate leaves " + waiting.join(" and ") + " waiting. Reassign flights by hand, or select Find a better arrangement."
				: "Select a flight to start.",
		);
	}
	/**
	 * Apply a compatible manual assignment or release its gate.
	 *
	 * @param right Selected gate.
	 */
	function park(right)
	{
		stop();
		undo.edited();
		const e = edges.find((p) => p.left === selected && p.right === right);
		if(!e) return paint("This flight needs " + labels[needs[selected]] + ".");
		const occupied = pairs.find((p) => p.right === right);
		if(occupied && occupied.left !== selected) return paint("Gate occupied. Release its aircraft first.");
		pairs = pairs.filter((p) => p.left !== selected);
		if(!occupied) pairs.push(e);
		paint(occupied ? "Gate released." : "Flight assigned.");
	}
	$(".planes").onclick = (e) => {
		stop();
		selected = +e.target.closest("button").dataset.id;
		paint("Select a gate for " + flights[selected]);
	};
	$(".planes").ondragstart = (e) => {
		selected = +e.target.closest("button").dataset.id;
		e.dataTransfer.setData("text/plain", flights[selected]);
	};
	$(".gates").ondragover = (e) => e.preventDefault();
	$(".gates").ondrop = $(".gates").onclick = (e) => {
		e.preventDefault();
		park(+e.target.closest("button").dataset.id);
	};
	$("[data-clear]").onclick = () => {
		if(pairs.length) undo.replaced("Cleared every assignment.", assignment());
		preset(false);
	};
	$("[data-greedy]").onclick = () => {
		undo.replaced("Parked each flight at the first free gate.", assignment());
		preset(true);
	};
	// Closing gate A releases only the flight parked there; reopening it changes nothing else.
	$("input").onchange = () => {
		stop();
		undo.edited();
		rebuild();
		const released = pairs.find((p) => !edges.some((e) => e.left === p.left && e.right === p.right));
		pairs = pairs.filter((p) => p !== released);
		selected = released ? released.left : needs.findIndex((_, i) => !pairs.some((e) => e.left === i));
		paint(
			closed()
				? released ? "Gate A closed. " + flights[released.left] + " needs another gate." : "Gate A closed."
				: "Gate A reopened.",
		);
	};
	$("[data-proposal]").onchange = resetVerdict;
	$("[data-check]").onclick = () => {
		const proposal = propose(edges);
		const { pairs: proposed, left, right } = proposal;
		switch($("[data-proposal]").value)
		{
			case "invalid":
				// Gate E is a standard stand, and the last flight needs both services.
				proposed[0] = { left: 4, right: 4 };
				break;
			case "double":
				proposed.push(edges.find(e => proposed.some(p => p.right === e.right && p.left !== e.left)));
				break;
			case "cover":
				(left.length ? left : right).pop();
				break;
			case "short":
				proposed.pop();
				break;
		}
		const result = check({ graph: g, pairs: proposed, left, right });
		const counts = proposed.length + " pairs, " + (left.length + right.length) + " marks. ";
		const verdict = $("[data-verdict]");
		if("error" in result)
		{
			verdict.textContent = "Rejected: " + result.error + " " + counts + "The proposal was not applied.";
			$("[data-fallback]").hidden = false;
			return;
		}
		stop();
		undo.replaced("Applied the checked assignment.", assignment());
		pairs = result.ok;
		certificate = proposal;
		paint("Lean checked the assignment without running its own search.");
		verdict.textContent = "Accepted: " + counts + "Every option touches a gold endpoint.";
	};
	$("[data-fallback]").onclick = () => runSolver([]);
	$("[data-solve]").onclick = () => runSolver(pairs);
	/**
	 * Run a new search without using any rejected proposal as a seed.
	 *
	 * @param initial Previously accepted or manually edited pairs.
	 */
	function runSolver(initial)
	{
		stop();
		const before = assignment();
		const { ok, error } = solve({ graph: g, initial });
		if(error) return paint(error);
		if(ok.steps.length) undo.replaced("Lean is reassigning flights.", before);
		const queue = [];
		for(const next of ok.steps)
		{
			const kept = pairs.filter((e) => next.some((p) => p.left === e.left && p.right === e.right));
			if(kept.length < pairs.length) queue.push(kept);
			queue.push(next);
			pairs = next;
		}
		/** Reveal the certified maximum after the final move. */
		function finish()
		{
			stop();
			pairs = ok.pairs;
			certificate = ok;
			paint(
				ok.left.length
					+ ok.right.length
					+ " gold endpoints cover every option. No matching can be larger."
					+ (pairs.length < 5 ? " Reopen gate A to park the remaining flight." : ""),
			);
		}
		if(!queue.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
		busy(true);
		/** Display one intermediate arrangement. */
		function advance()
		{
			if(!queue.length) return finish();
			pairs = queue.shift();
			paint("Reassigning along an alternating path…");
		}
		advance();
		timer = setInterval(advance, 600);
	}
	preset(true);
	return () => {
		stop();
		g.dispose();
	};
}
