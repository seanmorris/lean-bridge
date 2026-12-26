/** @file Sample the test shell's process tree, without changing its pipes or exit status. */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, watch } from "node:fs";
import { basename, join } from "node:path";

const [, , journal, output, shell] = process.argv;
const file = join(output, basename(journal) + ".jsonl");
let offset = 0, current = null;
const alive = () => {
	try
	{
		process.kill(process.ppid, 0);
		return process.ppid !== 1;
	}
	catch
	{
		return false;
	}
};

// Report presence at sample time, not arguments, file names or inferred CPU time.
const stages = {
	lean: /^(?:lean|lake|leanc)$/u
	, compiler: /^(?:clang(?:\+\+)?(?:-\d+)?|cc1(?:plus)?|gcc|g\+\+|rustc|javac|csc)$/u
	, linker: /^(?:ld(?:\.lld|\.bfd|\.gold)?|lld|wasm-ld|collect2|ar|llvm-ar)$/u
	, packaging: /^(?:tar|gzip|zip|xz|zstd|npm|pip|wheel|gem|cargo|mvn)$/u
};
const sample = () => {
	const sizes = new Map(), children = new Map(), present = new Set();
	const table = execFileSync("ps", ["-e", "-o", "pid=,ppid=,rss=,comm="], { encoding: "utf8" });
	for(const row of table.trim().split("\n"))
	{
		const [pid, parent, rss, name] = row.trim().split(/\s+/u);
		sizes.set(pid, { rss: Number(rss), name });
		if(!children.has(parent)) children.set(parent, []);
		children.get(parent).push(pid);
	}
	const sum = pid => {
		const proc = sizes.get(pid);
		if(!proc) return 0;
		for(const [stage, pattern] of Object.entries(stages))
			if(pattern.test(proc.name)) present.add(stage);
		return proc.rss + (children.get(pid) ?? []).reduce((total, child) => total + sum(child), 0);
	};
	const rss = sum(shell);
	if(rss)
	{
		current.samples++;
		for(const stage of present)
			current.stageSamples[stage] = (current.stageSamples[stage] ?? 0) + 1;
	}
	return rss;
};

const changes = watch(journal);
while(alive())
{
	const lines = readFileSync(journal, "utf8").split("\n");
	lines.pop(); // Only complete journal records.
	for(const record of lines.slice(offset))
	{
		const [kind, line, epoch, code] = record.split(" ");
		if(kind === "done") process.exit(0);
		if(kind === "start")
			current = { line: Number(line), start: Number(epoch), sampledPeakKiB: null, samples: 0, stageSamples: {} };
		else if(current && kind === "end")
		{
			const measurement = {
				...current, elapsedMs: Math.round((Number(epoch) - current.start) * 1000)
				, exitCode: Number(code)
			};
			appendFileSync(file, JSON.stringify(measurement) + "\n");
			console.log("ci-command", JSON.stringify(measurement));
			current = null;
		}
	}
	offset = lines.length;
	if(current)
	{
		const rss = sample();
		if(rss) current.sampledPeakKiB = Math.max(current.sampledPeakKiB ?? 0, rss);
	}
	// Wake on command boundaries, without adding a second of latency per step.
	await new Promise(resolve => {
		const wake = () => {
			clearTimeout(timer);
			changes.off("change", wake);
			resolve();
		};
		const timer = setTimeout(wake, 1000);
		changes.once("change", wake);
	});
}
changes.close();
