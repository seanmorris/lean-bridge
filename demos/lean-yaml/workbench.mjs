/** @file An editor for any YAML text. Only L4YAML decides what parses, and the package states its own limits. */
import { createEngine } from "./engine.mjs";
import { plainDocuments, displayPlain } from "./plain.mjs";
import { samples } from "./samples.mjs";
import { countValues, errorLine, renderDocuments } from "./view.mjs";

/** Longest the page lets one call run before it ends the worker. */
const deadline = 3000;
const views = [["values", "Values"], ["plain", "JavaScript"], ["live", "Live View"], ["written", "Written back"], ["canonical", "Canonical"]];
const bytes = text => new TextEncoder().encode(text).length;
const plural = (count, word) => count.toLocaleString("en-US") + " " + word + (count === 1 ? "" : "s");

/**
 * Mount the editor, the sample list, and the result views.
 *
 * @param root Workbench element.
 * @param busy Release the page after the first result is shown.
 * @param signal Aborted when the page leaves.
 */
export async function mount(root, busy, signal)
{
	const { document } = globalThis;
	root.innerHTML = `<div class="yaml-bench">
 <nav class="yaml-samples" aria-label="Sample documents"></nav>
 <section class="surface yaml-editor">
  <h2><label for="yaml-input">Your YAML</label><span data-size></span></h2>
  <textarea id="yaml-input" data-input spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea>
 </section>
 <section class="surface yaml-result">
  <h2><span data-headline role="status" aria-live="polite"></span><button type="button" data-line hidden></button></h2>
  <div class="yaml-views" role="group" aria-label="Result view"></div>
  <div data-view tabindex="0" aria-label="Result"></div>
 </section>
 <p class="yaml-note" data-note></p>
 <p class="yaml-facts"><span data-limits></span><span>L4YAML 0.7.0 · Lean 4.37.1</span>
  <a data-wrapper target="_blank" rel="noopener noreferrer">Lean wrapper ↗</a>
  <a data-license target="_blank" rel="noopener noreferrer">L4YAML license ↗</a></p>
</div>`;
	const find = selector => root.querySelector(selector);
	const bench = find(".yaml-bench");
	const input = find("[data-input]");
	const headline = find("[data-headline]");
	const lineButton = find("[data-line]");
	const view = find("[data-view]");
	const note = find("[data-note]");
	find("[data-wrapper]").href = new URL("./Yaml.lean", import.meta.url).href;
	find("[data-license]").href = new URL("./LICENSE.txt", import.meta.url).href;

	const engine = await createEngine(new URL("./worker.mjs", import.meta.url), deadline);
	const { limits } = engine;
	find("[data-limits]").textContent = "Reads up to " + plural(limits.bytes, "byte") + ", " + plural(limits.tokens, "token") + ", "
		+ limits.depth + " levels, and " + plural(limits.nodes, "value") + " · the page ends a call after " + deadline / 1000 + " s";

	let selected = "values";
	let latest = null;
	const tabs = new Map();
	for(const [id, label] of views)
	{
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = label;
		button.addEventListener("click", () => {
			selected = id;
			draw();
		});
		tabs.set(id, button);
		find(".yaml-views").append(button);
	}

	const chips = [];
	for(const { title, items } of samples)
	{
		const group = document.createElement("section");
		const heading = document.createElement("h2");
		heading.textContent = title;
		group.append(heading);
		for(const [label, text, explanation] of items)
		{
			const button = document.createElement("button");
			button.type = "button";
			button.textContent = label;
			button.addEventListener("click", () => {
				input.value = text;
				choose(button, explanation);
				run();
			});
			chips.push(button);
			group.append(button);
		}
		find(".yaml-samples").append(group);
	}

	/**
	 * Mark one sample as the source of the text, or none once the text has been edited.
	 *
	 * @param chip Sample button, or null.
	 * @param explanation Sentence shown under the panes.
	 */
	function choose(chip, explanation)
	{
		for(const button of chips) button.setAttribute("aria-pressed", String(button === chip));
		note.textContent = explanation;
	}

	/** Show the selected view of the latest outcome. */
	function draw()
	{
		for(const [id, button] of tabs) button.setAttribute("aria-pressed", String(id === selected));
		view.replaceChildren();
		lineButton.hidden = true;
		if(!latest) return;
		// Show a single diagnostic for refused documents.
		find(".yaml-views").hidden = latest.kind !== "ok";
		bench.dataset.kind = latest.kind;
		headline.textContent = latest.headline;
		if(latest.kind !== "ok")
		{
			const message = document.createElement("pre");
			message.textContent = latest.detail;
			view.append(message);
			if(latest.line !== null)
			{
				lineButton.hidden = false;
				lineButton.textContent = "Select line " + (latest.line + 1);
			}
			return;
		}
		const { result } = latest;
		if(selected === "values")
		{
			view.append(renderDocuments(document, result.parse.ok));
			return;
		}
		if(selected === "live")
		{
			liveEditor();
			return;
		}
		const answer = selected === "plain" ? plainDocuments(result.parse)
			: selected === "written" ? result.normalize : result.canonical;
		const text = document.createElement("pre");
		text.dataset.kind = Object.hasOwn(answer, "ok") ? "ok" : "error";
		text.textContent = Object.hasOwn(answer, "error") ? answer.error
			: selected === "plain" ? displayPlain(answer.ok) : answer.ok;
		view.append(text);
	}

	/** Preview an immutable edit inside the worker, with no live handles on the page. */
	function liveEditor()
	{
		const label = document.createElement("label");
		label.textContent = "Replace the first document with ";
		const edit = document.createElement("input");
		edit.value = "tasks: [build, test]";
		label.append(edit);
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = "Preview edit in Lean";
		const output = document.createElement("pre");
		output.setAttribute("aria-live", "polite");
		view.append(label, button, output);
		const update = async () => {
			const source = input.value;
			button.disabled = true;
			output.textContent = "Reading the first document in Lean…";
			const reply = await engine.run({ source, replacement: edit.value });
			if(signal?.aborted || !view.contains(output) || input.value !== source) return;
			button.disabled = false;
			if(reply.type !== "result") output.textContent = reply.message ?? "Preview stopped";
			else if(reply.result.error) output.textContent = reply.result.error;
			else
			{
				const { before, after } = reply.result;
				output.textContent = "Original after editing\n" + before + "\n\nNew document\n" + after;
			}
		};
		button.addEventListener("click", update);
		void update();
	}

	/** Send the current text to the package and show what comes back. */
	async function run()
	{
		const text = input.value;
		const size = bytes(text);
		find("[data-size]").textContent = plural(size, "byte");
		const outcome = await engine.run(text);
		if(signal?.aborted || outcome.type === "replaced" || text !== input.value) return;
		if(outcome.type === "stopped")
			latest = { kind: "stopped", headline: "Stopped", line: null
				, detail: "The call ran for " + deadline / 1000 + " seconds, so the page ended it. Nothing was returned." };
		else if(outcome.type === "failed")
			latest = { kind: "stopped", headline: "The package stopped", line: null, detail: outcome.message };
		else if(Object.hasOwn(outcome.result.parse, "error"))
		{
			const detail = outcome.result.parse.error;
			latest = { kind: "error", headline: "Refused", detail, line: errorLine(detail, text) };
		}
		else
		{
			const documents = outcome.result.parse.ok;
			const time = outcome.milliseconds < 10 ? outcome.milliseconds.toFixed(1) : Math.round(outcome.milliseconds);
			latest = { kind: "ok", result: outcome.result, line: null
				, headline: "Parsed · " + plural(documents.length, "document") + " · "
					+ plural(documents.reduce((total, value) => total + countValues(value), 0), "value") + " · " + time + " ms" };
		}
		draw();
	}

	let timer = 0;
	input.addEventListener("input", () => {
		choose(null, "");
		clearTimeout(timer);
		timer = setTimeout(run, 150);
	});
	lineButton.addEventListener("click", () => {
		const lines = input.value.split("\n");
		const start = lines.slice(0, latest.line).reduce((total, line) => total + line.length + 1, 0);
		input.focus();
		input.setSelectionRange(start, start + (lines[latest.line] ?? "").length);
	});

	const [label, text, explanation] = samples[0].items[0];
	input.value = text;
	choose(chips.find(button => button.textContent === label), explanation);
	await run();
	busy(false);
	return () => {
		clearTimeout(timer);
		engine.stop();
	};
}
