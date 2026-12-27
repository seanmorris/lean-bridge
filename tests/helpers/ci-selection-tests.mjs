/** @file Exercise the full and diagnostic partitions without a runner. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { lanes, selection, shards } from "../../scripts/ci-selection.mjs";

const dispatch = "workflow_dispatch";
const choices = source => [...source.matchAll(/^ {10}- '([\w-]+)'$/gmu)].map(m => m[1]);
const core = await readFile(".github/workflows/quality.yml", "utf8");
const matrix = await readFile(".github/workflows/consumer-matrix.yml", "utf8");

test("only manual dispatch narrows a complete partition", () => {
	for(const [kind, source, values] of [["core", core, shards.map(String)], ["consumer", matrix, Object.values(lanes).flat()]])
	{
		assert.deepEqual(choices(source.split("\npermissions:")[0]), values);
		assert.match(source, /default: full\n +options:\n +- full/u);
		assert.match(source, /group: .*format\('-diagnostic-\{0\}'/u);
		const full = selection(kind, dispatch, "full");
		assert.deepEqual(selection(kind, dispatch), full);
		assert.throws(() => selection(kind, dispatch, "unknown"));
		for(const value of values)
		{
			for(const event of ["push", "pull_request"])
				assert.deepEqual(selection(kind, event, value), full);
			const filter = selection(kind, dispatch, value);
			if(kind === "core")
				assert.deepEqual(shards.filter(n => !filter.exclude.some(e => e.shard === n)), [Number(value)]);
			else
			{
				for(const family of ["native", "managed"])
				{
					const profiles = lanes[family + "-consumers"];
					assert.deepEqual(profiles.filter(id => !filter[family].some(e => e.profile === id)), profiles.filter(id => id === value));
				}
				assert.deepEqual(filter.labels, full.labels.filter(label => label.profile === value));
			}
		}
	}
	assert.deepEqual(selection("consumer", dispatch, "full"), {
		native: [], managed: []
		, labels: [
			{ profile: "c-family", consumers: "c cpp" }
			, { profile: "python", consumers: "python" }
			, { profile: "rust", consumers: "rust" }
		]
	});
	assert.ok(core.includes("exclude: ${{ fromJSON(needs.static.outputs.exclude) }}"));
	assert.ok(core.includes("if: always() && (github.event_name != 'workflow_dispatch' || inputs.shard == 'full' || !inputs.shard)"));
});

test("each consumer selector runs only its profile and authentication, never aggregate gates", () => {
	const jobs = matrix.split("\njobs:\n")[1].trimEnd().split(/^ {2}(?=[\w-]+:$)/mu).filter(Boolean);
	const full = "github.event_name != 'workflow_dispatch' || inputs.lane == 'full' || !inputs.lane";
	for(const job of jobs)
	{
		const id = job.split(":")[0];
		const guard = /^ {4}if: (.*)$/mu.exec(job)?.[1];
		if(id === "type-surface-authentication" || /^ {4}needs: (?:callback-runtime|\[type-surface-authentication, (?:php-wasm-runtime|projection-runtime)\])$/mu.test(job))
			assert.equal(guard, undefined, id);
		else if(["support-summary", "optional-parameter-matrix", "php-wasm-observations", "wasi-consumer-finalize"].includes(id))
		{
			assert.equal(guard, "always() && (" + full + ")", id);
			assert.ok(job.includes("Diagnostic only (no " + id + ")"));
		}
		else assert.equal(guard, full + (lanes[id] ?? []).map(p => " || inputs.lane == '" + p + "'").join(""), id);
	}
	for(const id of Object.keys(lanes))
		assert.match(jobs.find(job => job.startsWith(id + ":")), /^ {4}needs: type-surface-authentication$/mu);
	for(const name of ["native", "managed", "labels"])
		assert.ok(matrix.includes("fromJSON(needs.type-surface-authentication.outputs." + name + ")"));
	for(const family of ["native", "managed"])
	{
		const job = jobs.find(item => item.startsWith(family + "-consumers:"));
		assert.ok(job.includes("LEAN_BRIDGE_CI_FAMILY: " + family + "\n"));
		assert.ok(job.includes("LEAN_BRIDGE_CI_PROFILE: ${{ matrix.profile }}"));
		assert.ok(job.includes("LEAN_BRIDGE_CI_FOCUSED: ${{ github.event_name == 'workflow_dispatch' && inputs.lane && inputs.lane != 'full' }}"));
		assert.equal(job.split("run: node scripts/consumer-ci.mjs baseline\n").length, 2);
	}
	assert.ok(matrix.includes("LEAN_BRIDGE_PYTHON_WORKERS: ${{ github.event_name == 'workflow_dispatch' && inputs.lane == 'python' && inputs.pair_python && '2' || '1' }}"));
	assert.ok(matrix.includes("summary --baselines shared"));
});

test("a split adds only the requested native runners and keeps the automatic matrix intact", () => {
	for(const event of ["push", "pull_request"])
		assert.deepEqual(selection("consumer", event, "python", true), selection("consumer", event));
	for(const lane of ["full", "python", "c-family"])
	{
		const normal = selection("consumer", dispatch, lane);
		const actual = selection("consumer", dispatch, lane, true);
		const companions = normal.labels.filter(row => row.profile !== "rust")
			.map(({ profile }) => ({ profile, part: "extra" }));
		assert.deepEqual(actual, { ...normal, labels: [...normal.labels, ...companions] });
		assert.ok(companions.length > 0 && companions.length <= 2);
	}
	for(const lane of ["rust", "jvm", "ruby", "node"]) assert.throws(() => selection("consumer", dispatch, lane, true));
	assert.ok(matrix.includes("        part: [main]\n"));
	assert.ok(matrix.includes("          CI_SPLIT: ${{ inputs.split_native }}"));
	assert.equal(matrix.split("LEAN_BRIDGE_SPLIT_NATIVE: ${{ github.event_name == 'workflow_dispatch' && inputs.split_native }}").length, 3);
});

test("split command inventories retain each command, log and evidence check at its original line", async t => {
	const dir = await mkdtemp(join(tmpdir(), "consumer-script-"));
	t.after(() => rm(dir, { recursive: true, force: true }));
	const { partitionCorpus } = await import("../../scripts/lib/consumer-partition.mjs");
	for(const [profile, tests, moved] of [["python", 46, 6], ["c-family", 21, 9]])
	{
		const id = "type_corpus_" + profile.replace("-", "_");
		const step = matrix.split("        id: " + id + "\n")[1].split("      - name: ")[0];
		assert.ok(step.includes("LEAN_BRIDGE_CORPUS_PART: ${{ github.event_name == 'workflow_dispatch' && inputs.split_native && matrix.part || '' }}"));
		const lines = step.split("        run: |\n")[1].split("\n        shell:")[0].split("\n").map(line => line.slice(10));
		const main = partitionCorpus(lines, profile, "main");
		const extra = partitionCorpus(lines, profile, "extra");
		assert.equal(main[0], "source scripts/env.sh");
		assert.equal(extra[0], main[0]);
		for(const [i, line] of lines.entries())
			if(i && line) assert.deepEqual([main[i], extra[i]].filter(Boolean), [line]);
		const count = part => part.filter(line => /(?:node --test|npm run |bash scripts\/run-)/u.test(line)).length;
		assert.equal(count(main), tests - moved);
		assert.equal(count(extra), moved);
		const file = join(dir, profile);
		await writeFile(file, lines.join("\n") + "\n");
		const plan = part => execFileSync("bash", [".github/actions/independent-checks/run.sh", "--plan", file], {
			encoding: "utf8"
			, env: { ...process.env, GITHUB_EVENT_NAME: dispatch
				, LEAN_BRIDGE_CI_PROFILE: profile, LEAN_BRIDGE_CORPUS_PART: part }
		}).trim().split("\n").filter(row => !row.endsWith(" blank"));
		const complete = plan(""), primary = plan("main"), companion = plan("extra");
		assert.equal(primary[0], companion[0]);
		assert.deepEqual([...primary, ...companion.slice(1)].sort(), complete.sort());
		assert.equal(companion.filter(row => row.endsWith(" test")).length, moved);
		const first = extra.findIndex((line, i) => i > 0 && line);
		assert.throws(() => partitionCorpus(lines.filter((_, i) => i !== first), profile, "extra"));
		assert.throws(() => partitionCorpus([...lines, lines[first]], profile, "main"));
		assert.throws(() => partitionCorpus(lines, profile, "unknown"));
		const handoff = "corpus-" + profile + "-${{ github.sha }}-${{ github.run_attempt }}-";
		assert.ok(matrix.includes("name: " + handoff + "${{ steps." + id + ".outcome }}"));
		assert.ok(matrix.includes("name: " + handoff + "success"));
		assert.ok(matrix.includes("LEAN_BRIDGE_COMPANION: ${{ steps.collect_" + id + ".outcome }}"));
	}
});

test("the main job requires exactly one successful companion on the same attempt", async t => {
	const root = await mkdtemp(join(tmpdir(), "consumer-jobs-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await writeFile(join(root, "gh"), '#!/bin/bash\nset -eu\n'
		+ 'test "$*" = "api --paginate repos/org/project/actions/runs/51/attempts/2/jobs?per_page=100"\n'
		+ 'echo "$JOBS"\n', { mode: 0o755 });
	const request = jobs => execFileSync("bash", ["scripts/wait-consumer-companion.sh"], {
		stdio: "pipe"
		, env: {
			PATH: root + ":" + process.env.PATH
			, GITHUB_REPOSITORY: "org/project"
			, GITHUB_RUN_ID: "51"
			, GITHUB_RUN_ATTEMPT: "2"
			, LEAN_BRIDGE_CI_PROFILE: "python", JOBS: JSON.stringify({ jobs })
		}
	});
	const job = { name: "Native consumer (python) (companion)", conclusion: "success" };
	request([job]);
	for(const jobs of [[], [job, job], [{ ...job, name: "Native consumer (c-family) (companion)" }]])
		assert.throws(() => request(jobs));
	for(const conclusion of ["failure", "skipped", "cancelled", "timed_out", "neutral"])
		assert.throws(() => request([{ ...job, conclusion }]));
});
