/**
 * Keep dedicated acceptance producers available without turning every push or
 * pull request into a repository-wide hosted-run stampede.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

const workflowDirectory = ".github/workflows";

const automaticEvents = new Set(["pull_request", "push"]);

const approvedAutomaticEvents = new Map([
	["checked-record-value-index-matrix.yml", ["pull_request", "push"]]
	, ["consumer-matrix.yml", ["pull_request", "push"]]
	, ["demo-benchmarks.yml", ["pull_request", "push"]]
	, ["demos-pages.yml", ["pull_request", "push"]]
	, ["dependent-checked-record-matrix.yml", ["pull_request", "push"]]
	, ["dependent-signature-complete.yml", ["pull_request", "push"]]
	, ["direct-proof-erasure-complete.yml", ["pull_request", "push"]]
	, ["host-null-complete.yml", ["pull_request", "push"]]
	, ["optional-parameter-complete.yml", ["pull_request", "push"]]
	, ["performance.yml", ["push"]]
	, ["quality.yml", ["pull_request", "push"]]
	, ["reproducible-release.yml", ["pull_request"]]
]);

const pathScopedAutomaticWorkflows = new Set([
	"checked-record-value-index-matrix.yml"
	, "consumer-matrix.yml"
	, "demo-benchmarks.yml"
	, "dependent-checked-record-matrix.yml"
	, "dependent-signature-complete.yml"
	, "direct-proof-erasure-complete.yml"
	, "host-null-complete.yml"
	, "optional-parameter-complete.yml"
	, "performance.yml"
	, "quality.yml"
	, "reproducible-release.yml"
]);

const qualificationBranch = "codex/locked-engines-2523, codex/owned-publication-qualification";
const nonSweepWorkflows = new Set([
	"candidate-jvm-corpus.yml"
	, "candidate-native-delivery.yml"
	, "candidate-npm-corpus.yml"
	, "checked-record-value-index-matrix.yml"
	, "consumer-matrix.yml"
	, "demo-benchmarks.yml"
	, "demos-pages.yml"
	, "dependent-checked-record-matrix.yml"
	, "dependent-signature-complete.yml"
	, "direct-proof-erasure-complete.yml"
	, "engine-images.yml"
	, "host-null-complete.yml"
	, "optional-parameter-complete.yml"
	, "owned-checked-record-npm-browser.yml"
	, "performance.yml"
	, "perl-consumer.yml"
	, "php-wasm-refinement-entry-promotion.yml"
	, "quality.yml"
	, "reproducible-release.yml"
	, "reviewed-fin-wasm-entry.yml"
]);

const sweepCron = index => {
	assert.ok(Number.isSafeInteger(index) && index >= 0 && index < 112);
	const day = Math.floor(index / 16);
	const minutes = index % 16 * 90 + 17;
	return `${minutes % 60} ${Math.floor(minutes / 60)} * * ${day}`;
};

const workflowEvents = source => {
	const start = source.indexOf("on:\n");
	assert.notEqual(start, -1, "workflow has an on block");
	const following = source.slice(start + "on:\n".length);
	const end = following.search(/^[a-z][a-z0-9_-]*:\s*$/mu);
	assert.notEqual(end, -1, "workflow has a top-level key after on");
	const block = following.slice(0, end);
	const events = [...block.matchAll(/^ {2}([a-z][a-z0-9_-]*):\s*$/gmu)]
		.map(match => match[1]);
	return { block, events };
};

const eventBody = (block, event) => {
	const startPattern = new RegExp(`^  ${event}:\\s*$`, "mu");
	const start = block.search(startPattern);
	assert.notEqual(start, -1, `${event} event exists`);
	const following = block.slice(start).replace(/^.*\n/u, "");
	const end = following.search(/^ {2}[a-z][a-z0-9_-]*:\s*$/mu);
	return end === -1 ? following : following.slice(0, end);
};

const scheduleCrons = source => {
	const { block, events } = workflowEvents(source);
	if(!events.includes("schedule")) return [];
	return [...eventBody(block, "schedule").matchAll(
		/^ {4}- cron: ["']([^"']+)["']\s*$/gmu
	)].map(match => match[1]);
};

const assertSweepSlot = (name, source, index) => {
	assert.ok(source.includes(
		"# One lane in the bounded weekly default-branch acceptance sweep."
	), `${name} documents its recurring sweep role`);
	const actual = scheduleCrons(source);
	assert.deepEqual(actual, [sweepCron(index)]
		, `${name} has its unique bounded weekly sweep slot`);
	return actual[0];
};

const assertWorkflowTriggerPolicy = (name, source) => {
	const { block, events } = workflowEvents(source);
	assert.equal(new Set(events).size, events.length, `${name} has unique events`);
	assert.ok(events.includes("workflow_dispatch"), `${name} remains explicitly runnable`);

	// A new dispatchable workflow needs a way to qualify its own introduction.
	if(name === "engine-images.yml")
	{
		assert.deepEqual(events, ["workflow_dispatch", "push"]);
		assert.equal(eventBody(block, "push").trim(), "branches: [" + qualificationBranch + "]", "engine push refs");
		return;
	}
	const actualAutomatic = events.filter(event => automaticEvents.has(event)).sort();
	const expectedAutomatic = [...(approvedAutomaticEvents.get(name) ?? [])].sort();
	assert.deepEqual(actualAutomatic, expectedAutomatic
		, `${name} has only reviewed push and pull-request activation`);

	// PRs test the proposed merge. Do not also launch the branch copy.
	// Gallery jobs are master-only; other workflows retain their existing tag coverage.
	if(expectedAutomatic.includes("push"))
	{
		const filter = eventBody(block, "push").split("    paths:\n")[0].trimEnd();
		const tags = ["demos-pages.yml", "demo-benchmarks.yml"].includes(name) ? "" : "\n    tags: ['**']";
		assert.equal(filter, "    branches: [master]" + tags, `${name} push refs`);
	}

	if(pathScopedAutomaticWorkflows.has(name))
	{
		for(const event of expectedAutomatic)
		{
			const body = eventBody(block, event);
			assert.match(body, /^ {4}paths:\s*$/mu, `${name} ${event} is path scoped`);
			assert.match(body, /^ {6}- /mu, `${name} ${event} has at least one path`);
		}
	}
};

// Candidate producers are deliberately not dispatchable or scheduled. Every job
// must select a specific VO1224 tag containing the exact commit being tested.
const candidateOnly = source => /^on:(?: create|\n {2}create:)\n+(?=permissions:)/mu.test(source);
const assertCandidateJobs = (name, source) => {
	assert.equal(source.match(/^on:/gmu)?.length, 1, name);
	const jobs = source.split("\njobs:\n")[1]?.split(/^ {2}[\w-]+:\n/gmu).slice(1);
	assert.ok(jobs?.length, name);
	for(const job of jobs)
	{
		const guards = [...job.matchAll(/^ {4}if: (.*(?:\n {6}.*)*)/gmu)];
		assert.equal(guards.length, 1, name);
		const condition = guards[0][1].replace(/^>-/u, "").trim().replace(/\s+/gu, " ")
			.replace(/^\$\{\{ (.*) \}\}$/u, "$1")
			.replaceAll(/github\.event\.ref == format\('ci\/vo1224-[\w./-]+\/\{0\}', github\.sha\)/gu, "@");
		assert.match(condition, /^(?:github\.event_name == 'create' && )?github\.event\.ref_type == 'tag' && (?:@|\( ?@(?: \|\| @)+\))$/u, name);
	}
};

const readWorkflows = async () => {
	const names = (await readdir(workflowDirectory))
		.filter(name => name.endsWith(".yml"))
		.sort();
	const sources = new Map();
	for(const name of names)
	{
		const source = await readFile(`${workflowDirectory}/${name}`, "utf8");
		if(candidateOnly(source)) assertCandidateJobs(name, source);
		else sources.set(name, source);
	}
	assert.equal(names.length - sources.size, 187, "review new tag-only candidate producers");
	assert.equal(sources.size, 132, "review every dispatchable workflow");
	return sources;
};

test("all workflows obey the reviewed automatic-trigger budget", async () => {
	const sources = await readWorkflows();
	for(const [name, source] of sources) assertWorkflowTriggerPolicy(name, source);
	const sweep = [...sources.keys()].filter(name => !nonSweepWorkflows.has(name));
	assert.equal(sweep.length, 112);
	const crons = sweep.map((name, index) =>
		assertSweepSlot(name, sources.get(name), index));
	assert.equal(new Set(crons).size, sweep.length
		, "weekly sweep slots do not overlap");

	assert.equal(approvedAutomaticEvents.size, 12);
	assert.equal(pathScopedAutomaticWorkflows.size, 11);
	assert.equal(nonSweepWorkflows.size, 20);
});

test("feature pushes cannot duplicate PR checks or launch the performance suite", async () => {
	const sources = await readWorkflows();
	for(const [name, events] of approvedAutomaticEvents)
	{
		if(!events.includes("push")) continue;
		const source = sources.get(name);
		for(const replacement of ["", "    branches: ['**']\n"])
		{
			const changed = source.replace("    branches: [master]\n", replacement);
			assert.notEqual(changed, source, name);
			assert.throws(() => assertWorkflowTriggerPolicy(name, changed), /push refs/u);
		}
	}
});

test("engine qualification rejects broad activation and release triggers", async () => {
	const name = "engine-images.yml";
	const source = await readFile(workflowDirectory + "/" + name, "utf8");
	for(const branch of ["master", "'**'", qualificationBranch + ", master"])
		assert.throws(() => assertWorkflowTriggerPolicy(name, source.replace(qualificationBranch, branch)), /engine push refs/u);
	assert.throws(() => assertWorkflowTriggerPolicy(name, source.replace("  push:", "  pull_request:")));
});

test("candidate producers reject branch creation, arbitrary tags and bypassed jobs", async () => {
	const name = "candidate-clr-host-fields.yml";
	const source = await readFile(`${workflowDirectory}/${name}`, "utf8");
	assert.ok(candidateOnly(source));
	assertCandidateJobs(name, source);
	for(const change of [
		source.replace("ref_type == 'tag'", "ref_type == 'branch'")
		, source.replace("github.sha", "github.ref")
		, source.replace("    if: ", "    if: true || ")
		, source + "\n  extra:\n    runs-on: ubuntu-24.04\n"
	]) assert.throws(() => assertCandidateJobs(name, change), assert.AssertionError);
});

test("the trigger policy fails closed on accidental dedicated-workflow fan-out", async () => {
	const name = "nominal-primitive-subtype-npm.yml";
	const source = await readFile(`${workflowDirectory}/${name}`, "utf8");
	for(const event of ["push", "pull_request"])
	{
		const altered = source.replace("  workflow_dispatch:\n"
			, `  ${event}:\n  workflow_dispatch:\n`);
		assert.notEqual(altered, source);
		assert.throws(() => assertWorkflowTriggerPolicy(name, altered));
	}
});

test("the recurring sweep fails closed on a removed or duplicate slot", async () => {
	const sources = await readWorkflows();
	const names = [...sources.keys()].filter(name => !nonSweepWorkflows.has(name));
	assert.equal(names.length, 112);
	const first = sources.get(names[0]);
	const second = sources.get(names[1]);
	const removed = first.replace(
		/ {2}# One lane in the bounded weekly default-branch acceptance sweep\.\n {2}schedule:\n {4}- cron: [^\n]+\n/u, "");
	assert.throws(() => assertSweepSlot(names[0], removed, 0));
	const duplicate = second.replace(`"${sweepCron(1)}"`
		, `"${sweepCron(0)}"`);
	assert.notEqual(duplicate, second);
	assert.throws(() => assertSweepSlot(names[1], duplicate, 1));
});
