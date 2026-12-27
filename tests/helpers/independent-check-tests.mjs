/** @file A workflow step that runs several test commands reports every failure in one run. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const wrapper = resolve(".github/actions/independent-checks/run.sh");
const shellLine = "        shell: bash .github/actions/independent-checks/run.sh {0}";
const workflows = [".github/workflows/consumer-matrix.yml", ".github/workflows/perl-consumer.yml"];
// The wrapper's own test-command pattern. A step line that matches it must never stay blocking unnoticed.
const testCommand = /^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|[^ "']*) +)*(?:node --test|npm run |bash scripts\/run-|bash scripts\/test-)/u;

/**
 * Run a command to its end and keep its exit status and output.
 *
 * @param command - Program to start.
 * @param args - Its arguments.
 * @param options - Working directory, environment, and whether it leads a new process group.
 * @param options.started - Called with the child process once it exists.
 */
const launch = (command, args, { started, ...options } = {}) => new Promise((done, failed) => {
	const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], ...options });
	let output = "";
	child.stdout.on("data", chunk => { output += chunk; });
	child.stderr.on("data", chunk => { output += chunk; });
	child.on("error", failed);
	child.on("close", (code, signal) => done({ code, signal, output }));
	started?.(child);
});

/**
 * Create a checkout-shaped folder whose test commands append their name to `ran.log`.
 *
 * @param t - Test context that removes the folder.
 */
const scratch = async t => {
	const root = await mkdtemp(join(tmpdir(), "independent-checks-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, "scripts"));
	// The real environment script turns on errexit and nounset in the step's own shell.
	await writeFile(join(root, "scripts/env.sh"), "set -euo pipefail\nexport LEAN_BRIDGE_TEST_ENVIRONMENT=1\n");
	await writeFile(join(root, "scripts/run-pass.sh"), "echo \"$1\" >> ran.log\necho \"report $1\" > \"$1.json\"\n");
	await writeFile(join(root, "scripts/run-fail.sh"), "echo \"$1\" >> ran.log\nexit 7\n");
	await writeFile(join(root, "scripts/run-wait.sh"), "echo \"$1\" >> ran.log\nsleep 60\n");
	// Not every job that runs these tests has ripgrep, so the sample steps get a stand-in with the same exit statuses.
	await mkdir(join(root, "bin"));
	await writeFile(join(root, "bin/rg"), "#!/bin/sh\nexec grep \"$@\"\n", { mode: 0o755 });
	return root;
};

/**
 * Run step lines through the wrapper, or through the runner's own shell.
 *
 * @param root - Folder from `scratch`.
 * @param lines - Lines of the step's `run` block.
 * @param shell - `wrapper` or `runner`.
 * @param controls - Optional diagnostic environment.
 */
const step = async (root, lines, shell = "wrapper", controls = {}) => {
	await writeFile(join(root, "step.sh"), lines.join("\n") + "\n");
	await rm(join(root, "ran.log"), { force: true });
	// A step that names no shell runs under `bash -e`, and the wrapper keeps exactly that.
	const args = shell === "wrapper" ? [wrapper, "step.sh"] : ["-e", "step.sh"];
	const env = {
		...process.env, RUNNER_TEMP: root, LEAN_BRIDGE_CI_TIMINGS: ""
		, LEAN_BRIDGE_PYTHON_WORKERS: "1"
		, PATH: join(root, "bin") + ":" + process.env.PATH, ...controls
	};
	const result = await launch("bash", args, { cwd: root, env });
	const ran = await readFile(join(root, "ran.log"), "utf8").then(text => text.trim().split("\n"), () => []);
	const errors = result.output.split("\n").filter(line => line.startsWith("::error title=Check failed::"));
	const skipped = result.output.split("\n").filter(line => line.startsWith("::notice title=Check not run::"));
	return { ...result, ran, errors, skipped };
};

test("command timing retains both statuses without recording arguments", async t => {
	const root = await scratch(t);
	const output = join(root, "measurements");
	const result = await step(root, [
		"bash scripts/run-fail.sh private", "bash scripts/run-pass.sh sibling"
	], "wrapper", { LEAN_BRIDGE_CI_TIMINGS: output });
	assert.equal(result.code, 1);
	const [file] = await readdir(output);
	const raw = await readFile(join(output, file), "utf8");
	assert.doesNotMatch(raw, /private|sibling|run-fail/u);
	const rows = raw.trim().split("\n").map(line => JSON.parse(line));
	assert.deepEqual(rows.map(row => [row.line, row.exitCode]), [[1, 7], [2, 0]]);
	for(const row of rows)
	{
		assert.ok(row.start > 0 && row.elapsedMs >= 0);
		assert.ok(row.sampledPeakKiB === null || row.sampledPeakKiB > 0);
	}
});

test("paired diagnostics overlap only reviewed Python suites and fail if either interpreter fails", async t => {
	const root = await scratch(t);
	const suite = "scripts/run-fin-late-native-ci.sh";
	await writeFile(join(root, suite), [
		'echo "$TMPDIR" > "$1.temp"'
		, 'echo "$LEAN_BRIDGE_PYTHON" > "$1.path"'
		, 'for i in {1..100}; do test -s python311.path && test -s python312.path && break; sleep .02; done'
		, 'test -s python311.path && test -s python312.path || exit 90'
		, 'if [ "$1" = python311 ]; then exit 7; fi'
	].join("\n"));
	const first = "LEAN_BRIDGE_PYTHON='/bin/bash' bash " + suite + " python311";
	const second = "LEAN_BRIDGE_PYTHON='/bin/true' bash " + suite + " python312";
	const env = { LEAN_BRIDGE_PYTHON_WORKERS: "2" };
	const result = await step(root, [first, second, "bash scripts/run-pass.sh later"], "wrapper", env);
	assert.equal(result.code, 1, result.output);
	assert.match(result.output, /"lane":"python311".*"code":7/u);
	assert.match(result.output, /"lane":"python312".*"code":0/u);
	assert.deepEqual(result.ran, ["later"]);
	const read = file => readFile(join(root, file), "utf8");
	assert.notEqual(await read("python311.temp"), await read("python312.temp"));
	assert.equal(await read("python311.path"), "/bin/bash\n");
	assert.equal(await read("python312.path"), "/bin/true\n");
	assert.equal((await step(root, [first], "wrapper", env)).code, 64);
});

test("a step runs every test command and reports each failure once", async t => {
	const root = await scratch(t);
	const lines = [
		"source scripts/env.sh"
		, "bash scripts/run-fail.sh early"
		, "bash scripts/run-pass.sh sibling"
		, "LEAN_BRIDGE_MODE=1 bash scripts/run-fail.sh middle"
		, "export LEAN_BRIDGE_LATER=1"
		, "bash scripts/run-pass.sh second-sibling"
		, "bash scripts/run-fail.sh late"
	];
	const wrapped = await step(root, lines);
	assert.equal(wrapped.code, 1);
	assert.deepEqual(wrapped.ran, ["early", "sibling", "middle", "second-sibling", "late"]);
	assert.deepEqual(wrapped.errors, [
		"::error title=Check failed::line 2 exited 7: bash scripts/run-fail.sh early"
		, "::error title=Check failed::line 4 exited 7: LEAN_BRIDGE_MODE=1 bash scripts/run-fail.sh middle"
		, "::error title=Check failed::line 7 exited 7: bash scripts/run-fail.sh late"
	]);
	// The runner's own shell stops at the first of the three.
	const plain = await step(root, lines, "runner");
	assert.equal(plain.code, 7);
	assert.deepEqual(plain.ran, ["early"]);
	// With no failure the two shells agree, and the wrapper prints no annotation.
	const passing = lines.map(line => line.replace("run-fail.sh", "run-pass.sh"));
	for(const shell of ["wrapper", "runner"])
	{
		const result = await step(root, passing, shell);
		assert.equal(result.code, 0, shell);
		assert.deepEqual(result.ran, ["early", "sibling", "middle", "second-sibling", "late"], shell);
		assert.deepEqual([...result.errors, ...result.skipped], [], shell);
	}
});

test("evidence checks run for a passing command and are never read for a failed one", async t => {
	const root = await scratch(t);
	// A report left by an earlier command must not pass as the failed command's evidence.
	await writeFile(join(root, "stale.json"), "left by an earlier command\n");
	const failed = await step(root, [
		"bash scripts/run-fail.sh producer > producer.log 2>&1"
		, "cat producer.log"
		, "test -s stale.json"
		, "rg -q producer stale.json"
		, "for report in stale stale; do"
		, "  test -s \"$report.json\""
		, "done"
		, "bash scripts/run-pass.sh next"
		, "test -s next.json"
	]);
	assert.equal(failed.code, 1);
	assert.deepEqual(failed.ran, ["producer", "next"]);
	assert.equal(failed.errors.length, 1);
	assert.deepEqual(failed.skipped.map(line => /line (\d+) /u.exec(line)[1]), ["3", "4", "5"]);
	// A passing command with a missing or wrong report is a recorded failure, and later commands still run.
	const missing = await step(root, [
		"bash scripts/run-pass.sh producer"
		, "test -s producer.json"
		, "test -s absent.json"
		, "rg -q 'no such text' producer.json"
		, "bash scripts/run-pass.sh next"
	]);
	assert.equal(missing.code, 1);
	assert.deepEqual(missing.ran, ["producer", "next"]);
	assert.deepEqual(missing.errors.map(line => /line (\d+) exited (\d+)/u.exec(line).slice(1)), [["3", "1"], ["4", "1"]]);
	assert.deepEqual(missing.skipped, []);
	// Every missing report in a loop of checks is recorded, and the command after the loop still runs.
	const loop = await step(root, [
		"bash scripts/run-pass.sh producer"
		, "for report in absent producer another; do"
		, "  test -s \"$report.json\""
		, "done"
		, "bash scripts/run-pass.sh next"
	]);
	assert.equal(loop.code, 1);
	assert.deepEqual(loop.ran, ["producer", "next"]);
	assert.deepEqual(loop.errors, [
		"::error title=Check failed::line 3 exited 1: test -s \"$report.json\""
		, "::error title=Check failed::line 3 exited 1: test -s \"$report.json\""
	]);
	// A loop that does anything besides checks keeps the runner's behavior and stops at its first failure.
	const mixed = await step(root, [
		"bash scripts/run-pass.sh producer"
		, "for report in absent another; do"
		, "  test -s \"$report.json\""
		, "  echo \"$report\""
		, "done"
		, "bash scripts/run-pass.sh never"
	]);
	assert.equal(mixed.code, 1);
	assert.deepEqual(mixed.ran, ["producer"]);
	assert.deepEqual(mixed.errors, []);
	// A check before the first test command is a precondition and still stops the step.
	const precondition = await step(root, ["test -s absent.json", "bash scripts/run-pass.sh never"]);
	assert.equal(precondition.code, 1);
	assert.deepEqual(precondition.ran, []);
});

test("a failed setup line still stops the step at once and keeps the failures recorded before it", async t => {
	const root = await scratch(t);
	const result = await step(root, [
		"source scripts/env.sh"
		, "bash scripts/run-fail.sh before"
		, "mkdir absent/directory"
		, "bash scripts/run-pass.sh after"
	]);
	assert.equal(result.code, 1);
	assert.deepEqual(result.ran, ["before"]);
	assert.equal(result.errors.length, 1);
	assert.match(result.output, /the step stopped with exit status 1 after 1 recorded failures/u);
	// An unset name is fatal under the environment script's nounset, as it is in the runner's shell.
	const unset = await step(root, ["source scripts/env.sh", "bash scripts/run-pass.sh before", "echo \"$LEAN_BRIDGE_NEVER_SET\"", "bash scripts/run-pass.sh after"]);
	assert.notEqual(unset.code, 0);
	assert.deepEqual(unset.ran, ["before"]);
});

test("nothing a step does to its own status, traps, or variables clears a recorded failure", async t => {
	const root = await scratch(t);
	const masks = [
		["an explicit successful exit", ["bash scripts/run-fail.sh only", "exit 0"]]
		, ["an exit trap that reports success", ["trap 'exit 0' EXIT", "bash scripts/run-fail.sh only"]]
		, ["a status variable of its own", ["status=0", "bash scripts/run-fail.sh only", "exit \"$status\""]]
		, ["the wrapper's group variable", ["bash scripts/run-fail.sh only", "__lean_bridge_group=passed", "test -s absent.json"]]
		, ["a failure in the last command of a passing group", ["bash scripts/run-pass.sh first", "bash scripts/run-fail.sh only", "bash scripts/run-pass.sh last"]]
	];
	for(const [name, lines] of masks)
	{
		const result = await step(root, lines);
		assert.notEqual(result.code, 0, name);
		assert.ok(result.ran.includes("only"), name);
	}
	// The record's path cannot be redirected either: the assignment itself fails.
	const redirected = await step(root, ["bash scripts/run-fail.sh only", "__lean_bridge_record=/dev/null", "bash scripts/run-pass.sh never"]);
	assert.notEqual(redirected.code, 0);
	assert.equal(redirected.errors.length, 1);
	assert.deepEqual(redirected.ran, ["only"]);
	// Replacing or removing the recorder before any failure is itself fatal, so no command runs unrecorded.
	for(const line of ["__lean_bridge_check_failed() { :; }", "unset -f __lean_bridge_check_failed", "__lean_bridge_note() { :; }"])
	{
		const replaced = await step(root, [line, "bash scripts/run-fail.sh never"]);
		assert.notEqual(replaced.code, 0, line);
		assert.deepEqual(replaced.ran, [], line);
	}
});

test("pipelines, joined commands, and continued lines are each one recorded command", async t => {
	const root = await scratch(t);
	const result = await step(root, [
		"source scripts/env.sh"
		, "bash scripts/run-fail.sh piped 2>&1 | tee piped.log"
		, "bash scripts/run-pass.sh joined && bash scripts/run-fail.sh joined-second"
		, "bash scripts/run-fail.sh \\"
		, "  continued \\"
		, "  2>&1 | tee continued.log"
		, "bash scripts/run-pass.sh last"
	]);
	assert.equal(result.code, 1);
	assert.deepEqual(result.ran, ["piped", "joined", "joined-second", "continued", "last"]);
	assert.deepEqual(result.errors.map(line => /line (\d+) /u.exec(line)[1]), ["2", "3", "4"]);
	// Without pipefail the runner's shell takes a pipeline's status from its last command, and so does the wrapper.
	for(const shell of ["runner", "wrapper"])
	{
		const lenient = await step(root, ["bash scripts/run-fail.sh piped 2>&1 | tee piped.log", "bash scripts/run-pass.sh last"], shell);
		assert.equal(lenient.code, 0, shell);
		assert.deepEqual(lenient.ran, ["piped", "last"], shell);
	}
	// A command that handles its own status keeps doing so.
	const handled = await step(root, ["status=0", "bash scripts/run-fail.sh own || status=1", "bash scripts/run-pass.sh next", "exit \"$status\""]);
	assert.equal(handled.code, 1);
	assert.deepEqual(handled.ran, ["own", "next"]);
	assert.deepEqual(handled.errors, []);
});

test("a termination request or an interrupt stops the step without starting its next command", async t => {
	for(const [signal, status] of [["SIGTERM", 143], ["SIGINT", 130]])
	{
		const root = await scratch(t);
		await writeFile(join(root, "step.sh"), "bash scripts/run-wait.sh first\nbash scripts/run-pass.sh second\n");
		let group = 0;
		const running = launch("bash", [wrapper, "step.sh"], {
			cwd: root, env: { ...process.env, RUNNER_TEMP: root }, detached: true
			, started: child => { group = child.pid; }
		});
		t.after(() => {
			try
			{
				process.kill(-group, "SIGKILL");
			}
			catch
			{
				// The group has already gone.
			}
		});
		for(let attempt = 0; attempt < 400; attempt++)
		{
			if(await access(join(root, "ran.log")).then(() => true, () => false)) break;
			await new Promise(done => { setTimeout(done, 25); });
		}
		process.kill(-group, signal);
		const result = await running;
		assert.equal(result.code, status, signal);
		assert.equal(await readFile(join(root, "ran.log"), "utf8"), "first\n", signal);
		// The same holds when the signal reaches only the running command and the step's shell lives on.
		await writeFile(join(root, "scripts/run-signal.sh"), "echo \"$1\" >> ran.log\nkill -s " + signal.slice(3) + " $$\n");
		const alone = await step(root, ["bash scripts/run-signal.sh first", "bash scripts/run-pass.sh second"]);
		assert.equal(alone.code, status, signal);
		assert.deepEqual(alone.ran, ["first"], signal);
	}
});

test("the step's commands see the same signal dispositions as under the runner's shell", async t => {
	const root = await scratch(t);
	// A background command of a shell without job control ignores SIGINT unless the wrapper restores it.
	const lines = ["grep -E '^Sig(Blk|Ign)' /proc/self/status"];
	const masks = [];
	for(const shell of ["runner", "wrapper"])
	{
		const result = await step(root, lines, shell);
		assert.equal(result.code, 0, shell);
		masks.push(result.output.split("\n").filter(line => line.startsWith("Sig")));
	}
	assert.equal(masks[0].length, 2);
	assert.deepEqual(masks[1], masks[0]);
});

test("a step the wrapper cannot read line by line is refused before any command runs", async t => {
	const root = await scratch(t);
	for(const lines of [
		["bash scripts/run-pass.sh first", "cat <<TEXT", "bash scripts/run-fail.sh inside", "TEXT"]
		, ["bash scripts/run-pass.sh first", "echo \"an open quote", "bash scripts/run-fail.sh inside\""]
		, ["bash scripts/run-pass.sh first", "for name in a b; do", "  echo \"$name\""]
	]) {
		const result = await step(root, lines);
		assert.equal(result.code, 64, lines[1]);
		assert.deepEqual(result.ran, []);
	}
});

/**
 * Whether a test command handles its own status, on its first line or on a line a backslash joins to it.
 *
 * @param body - Lines of the step's `run` block.
 * @param index - Position of the command's first line.
 */
const handled = (body, index) => {
	let command = body[index];
	for(let next = index; body[next].endsWith("\\"); next++) command += "\n" + body[next + 1];
	return command.includes("||");
};

/**
 * Collect every `run` block of a workflow with its position and whether the wrapper runs it.
 *
 * @param source - Workflow text.
 */
const runBlocks = source => {
	const lines = source.split("\n");
	const blocks = [];
	for(const [index, line] of lines.entries())
	{
		if(line !== "        run: |") continue;
		const body = [];
		for(let next = index + 1; next < lines.length && (lines[next] === "" || lines[next].startsWith("          ")); next++)
			body.push(lines[next].slice(10));
		let start = index;
		while(!lines[start].startsWith("      - ")) start--;
		let end = index + 1;
		while(end < lines.length && !/^ {0,6}[^ ]/u.test(lines[end])) end++;
		const text = lines.slice(start, end).join("\n");
		blocks.push({ line: index + 1, body, wrapped: text.split("\n").includes(shellLine), text });
	}
	return blocks;
};

test("every consumer step with two or more test commands runs them all, and its plan covers each one", async t => {
	const root = await mkdtemp(join(tmpdir(), "independent-plan-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	for(const path of workflows)
	{
		const source = await readFile(path, "utf8");
		const blocks = runBlocks(source);
		assert.equal(source.split(shellLine + "\n").length - 1, blocks.filter(block => block.wrapped).length, path);
		assert.ok(blocks.some(block => block.wrapped), path);
		for(const block of blocks)
		{
			const where = path + ":" + block.line;
			const commands = [...block.body.keys()].filter(index => testCommand.test(block.body[index]));
			// A test command inside a loop or a function stays blocking unless it handles its own status.
			assert.deepEqual(block.body.filter(line => /^\s/u.test(line) && testCommand.test(line.trim()) && !line.includes("||")), [], where);
			if(!block.wrapped)
			{
				// Outside the wrapper, a step may leave one test command to stop it and must handle every other status itself.
				assert.ok(commands.filter(index => !handled(block.body, index)).length < 2, where);
				continue;
			}
			// The wrapper replaces the runner's implicit shell only. An explicit one would lose its pipefail.
			assert.doesNotMatch(block.text, /^ {8}shell: bash$/mu, where);
			// The wrapper's path is relative to the workspace.
			assert.doesNotMatch(block.text, /^ {8}working-directory:/mu, where);
			// A step that lets later steps run after its failure must have its outcome enforced.
			if(/^ {8}continue-on-error: true$/mu.test(block.text))
			{
				const id = /^ {8}id: ([\w-]+)$/mu.exec(block.text)?.[1];
				assert.ok(id && source.includes("steps." + id + ".outcome != 'success'"), where);
			}
			assert.doesNotMatch(block.body.join("\n"), /__lean_bridge_/u, where);
			// The runner replaces expressions before it writes the step's script.
			await writeFile(join(root, "step.sh"), block.body.join("\n").replaceAll(/\$\{\{[^}]*\}\}/gu, "value") + "\n");
			const plan = await launch("bash", [wrapper, "--plan", join(root, "step.sh")]);
			assert.equal(plan.code, 0, where + "\n" + plan.output);
			const kinds = new Map(plan.output.trim().split("\n").map(row => row.split(" ")).map(([number, kind]) => [Number(number), kind]));
			assert.ok([...kinds.values()].includes("test"), where);
			for(const index of commands)
				assert.equal(kinds.get(index + 1), handled(block.body, index) ? "handled" : "test", where + ": " + block.body[index]);
			const rendered = await launch("bash", [wrapper, "--render", join(root, "step.sh")]);
			assert.equal(rendered.code, 0, where);
			await writeFile(join(root, "rendered.sh"), rendered.output);
			const syntax = await launch("bash", ["-n", join(root, "rendered.sh")]);
			assert.equal(syntax.code, 0, where + "\n" + syntax.output);
		}
	}
});

test("every job with a wrapped step has the wrapper checked out on a runner that can run it", async () => {
	for(const path of workflows)
	{
		const source = await readFile(path, "utf8");
		const jobs = source.split("\njobs:\n")[1].split(/^ {2}(?=[\w-]+:$)/mu).filter(job => job.includes(shellLine + "\n"));
		assert.ok(jobs.length > 0, path);
		for(const job of jobs)
		{
			const id = /^[\w-]+/u.exec(job)[0];
			assert.match(job, /^ {6}- [*&]upload-command-timings$/mu, id);
			// GNU env restores the default signals, and the wrapper's path is relative to the workspace.
			assert.match(job, /^ {4}runs-on: ubuntu-24\.04$/mu, id);
			assert.doesNotMatch(job, /^ {4}container:|^ {4}defaults:/mu, id);
			// The sparse checkout must hold the wrapper, at the workspace root, before the first step that names it.
			const start = job.search(/^ {6}(?:- | {2})uses: actions\/checkout@/mu);
			assert.ok(start >= 0 && start < job.indexOf(shellLine), id);
			const checkout = job.slice(start).split("\n      - ")[0];
			assert.doesNotMatch(checkout, /^ {10}path:/mu, id);
			const patterns = /^ {10}sparse-checkout: \$\{\{ env\.(\w+) \}\}$/mu.exec(checkout)?.[1];
			assert.ok(patterns, id);
			const block = source.split("\n  " + patterns + ": |\n")[1].split(/^ {2}\S/mu)[0];
			assert.ok(block.split("\n").includes("    /.github/"), id + ": " + patterns);
		}
	}
});

test("a failed Perl corpus comparison still lets the owned package step run and still fails the job", async () => {
	const source = await readFile(".github/workflows/perl-consumer.yml", "utf8");
	const job = source.split("\n  perl:\n")[1].split(/^ {2}(?=[\w-]+:$)/mu)[0];
	const steps = job.split("\n      - ").slice(1);
	const named = name => steps.findIndex(step => step.startsWith("name: " + name + "\n"));
	const install = named("Test both install paths on this Perl configuration");
	const corpus = named("Compare installed Perl corpus packages with fresh Lean results");
	const owned = named("Verify owned Perl values and installed CPAN archives");
	const enforce = named("Enforce the Perl corpus comparison");
	assert.ok(install >= 0 && install < corpus && corpus + 1 === owned && owned < enforce);
	// The install step prepares what both later steps use, so its failure still ends the job.
	assert.doesNotMatch(steps[install], /continue-on-error/u);
	assert.match(steps[corpus], /^ {8}id: type_corpus_perl\n {8}continue-on-error: true$/mu);
	// The owned step has no condition of its own, so it runs unless an untolerated step failed.
	assert.doesNotMatch(steps[owned], /^ {8}(?:if|continue-on-error):/mu);
	assert.equal(steps[enforce].trimEnd().split("\n").slice(-2).join("\n")
		, "        if: always() && steps.type_corpus_perl.outcome != 'success'\n        run: exit 1");
	// The two steps share no report folder, so nothing the comparison writes is evidence for the owned step.
	const folders = step => new Set(step.match(/build\/[\w.-]+/gu));
	assert.ok(folders(steps[corpus]).size > 0 && folders(steps[owned]).size > 0);
	assert.deepEqual([...folders(steps[corpus])].filter(folder => folders(steps[owned]).has(folder)), []);
});
