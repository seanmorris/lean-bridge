/** @file Parse only the example strings, never URL, form, or DOM content. */
import { scenarios } from "./scenarios.mjs";

const { document } = globalThis;
const lab = document.querySelector(".yaml-lab");
const topics = lab.querySelector(".yaml-scenarios");
const choices = lab.querySelector(".yaml-switches");
const [source, output] = lab.querySelectorAll(".yaml-columns pre");
const note = lab.querySelector(".yaml-note");
const status = lab.querySelector("[data-result]");
let current = 0;

/**
 * Render the selected output only if a more recent selection hasn't replaced it.
 *
 * @param variant The caption, fixed input, and explanation for this example.
 */
async function parse(variant)
{
	const [, input, explanation] = variant;
	const request = ++current;
	source.textContent = input;
	output.textContent = "";
	status.textContent = "Loading…";
	lab.dataset.state = "loading";
	note.textContent = "Loading the parser in your browser…";
	try
	{
		const { normalize } = await import("../constraints/lean-yaml-pilot/runtime/lean-yaml-pilot.mjs");
		if(request !== current) return;
		const result = normalize(input);
		const ok = Object.hasOwn(result, "ok");
		const value = ok ? result.ok : result.error;
		if(typeof value !== "string") throw new Error("Unexpected L4YAML result");
		lab.dataset.state = ok ? "ok" : "error";
		status.textContent = ok ? "Parsed" : "Parse error";
		output.textContent = value;
		note.textContent = explanation;
	}
	catch
	{
		if(request !== current) return;
		lab.dataset.state = "unavailable";
		status.textContent = "Unavailable";
		note.textContent = "The parser couldn’t run. Reload this page to try again.";
	}
}

/**
 * Keep focus on the chosen control as its value changes.
 *
 * @param group Container for the buttons.
 * @param labels Short choices.
 * @param select Update the example for the selected index.
 */
function buttons(group, labels, select)
{
	group.replaceChildren();
	const activate = index => {
		for(const [i, button] of [...group.children].entries())
			button.setAttribute("aria-pressed", String(i === index));
		select(index);
	};
	labels.forEach((label, index) => {
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = label;
		button.addEventListener("click", () => activate(index));
		group.append(button);
	});
	activate(0);
}

buttons(topics, scenarios.map(item => item.title), index => {
	const { variants } = scenarios[index];
	buttons(choices, variants.map(([label]) => label), item => parse(variants[item]));
});

const intro = lab.querySelector(".yaml-intro");
intro.nextElementSibling.hidden = false;
intro.remove();
lab.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
