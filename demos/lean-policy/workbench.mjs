/** @file A publishing policy for one user. Only Lean decides whether to allow access. */
import { evaluate } from "./runtime.mjs";

const roles = ["Editor", "Writer", "Freeze"];
const labels = ids => ids.map(id => roles[id]).join(", ") || "None";
const outcomes = {
	allowed: "Allowed"
	, vetoed: "Denied by rule"
	, noGrant: "Denied by default"
};

/**
 * Mount an editable policy. The controls are the model, not a second evaluator.
 *
 * @param root Workbench element.
 * @param busy Release the benchmark after the initial evaluation.
 */
export function mount(root, busy)
{
	const check = (id, label) => `<label><input type="checkbox" data-key="${id}"> ${label}</label>`;
	root.innerHTML = `<div class="policy-lab">
 <div class="toolbar">
  <button data-freeze>Editorial freeze</button>
  <button data-loop>Inheritance loop</button>
  <button data-clear>Clear all</button>
 </div>
 <section class="surface policy-answer" role="status">
  <div><span>Can Sam publish?</span><strong data-verdict></strong></div>
  <dl>
   <div><dt>Effective roles</dt><dd data-effective></dd></div>
   <div><dt>Grants</dt><dd data-grants></dd></div>
   <div><dt>Denials</dt><dd data-vetoes></dd></div>
  </dl>
  <p data-reason></p>
 </section>
 <p class="hint">Assign Sam a role, then choose which other roles it inherits. A denial takes priority over every grant.</p>
 <div class="policy-columns">${roles.map((role, i) => `
  <section class="surface">
   <h2>${role}</h2>
   ${check("assigned-" + i, "Assigned to Sam")}
   <fieldset><legend>${role} can publish?</legend>
    ${check("grant-" + i, "Grant")}${check("deny-" + i, "Deny")}
   </fieldset>
   <fieldset><legend>${role} inherits from</legend>
    ${roles.map((parent, j) => i === j ? "" : check(i + "-" + j, parent)).join("")}
   </fieldset>
  </section>`).join("")}</div>
 <p class="hint">Try removing Freeze from Editor’s inherited roles. Then try a loop with no grants. The example evaluates a policy. Your application identifies the user and enforces the result.</p>
</div>`;
	const $ = selector => root.querySelector(selector);
	const checked = key => $(`[data-key="${key}"]`).checked;
	/** Keep focus on the control that changed. */
	function update()
	{
		const graph = { count: roles.length, assigned: [], links: [] }, rules = [];
		for(const role of roles.keys())
		{
			if(checked("assigned-" + role)) graph.assigned.push(role);
			for(const parent of roles.keys())
				if(role !== parent && checked(role + "-" + parent)) graph.links.push({ child: role, parent });
			if(checked("grant-" + role)) rules.push({ role, action: 0, grant: true });
			if(checked("deny-" + role)) rules.push({ role, action: 0, grant: false });
		}
		const verdict = $("[data-verdict]");
		verdict.textContent = "Unavailable";
		verdict.dataset.kind = "";
		$("[data-reason]").textContent = "";
		for(const key of ["effective", "grants", "vetoes"]) $(`[data-${key}]`).textContent = "—";
		const result = evaluate({ graph, rules }, 0);
		if("error" in result) throw Error(result.error);
		const { effective, grants, vetoes, verdict: { kind } } = result.ok;
		verdict.textContent = outcomes[kind];
		verdict.dataset.kind = kind;
		$("[data-effective]").textContent = labels(effective);
		$("[data-grants]").textContent = labels(grants);
		$("[data-vetoes]").textContent = labels(vetoes);
		$("[data-reason]").textContent = {
			allowed: "Sam has a grant and no denial."
			, vetoed: grants.length ? "A denial overrides Sam’s grant." : "A role explicitly denies publishing."
			, noGrant: "None of Sam’s roles grant permission to publish."
		}[kind];
	}
	const preset = keys => {
		for(const input of root.querySelectorAll("[data-key]")) input.checked = keys.includes(input.dataset.key);
		update();
	};
	const freeze = () => preset(["assigned-0", "grant-0", "0-1", "0-2", "deny-2"]);
	$("[data-freeze]").onclick = freeze;
	$("[data-clear]").onclick = () => preset([]);
	$("[data-loop]").onclick = () => preset(["assigned-0", "0-1", "1-0"]);
	$(".policy-lab").onchange = update;
	freeze();
	busy(false);
	return () => busy(false);
}
