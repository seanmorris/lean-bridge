/** @file Run a reviewed Python suite on both installed interpreters for a diagnostic comparison. */
import { spawn } from "node:child_process";
import { realpathSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const [, , suite, first, second] = process.argv;
if(!/^run-(?:fin-late-native|reviewed-subtype-host|checked-record-host|structural-subtype)-ci\.sh$/u.test(suite))
	throw new Error("Not a paired Python suite");
if(realpathSync(first) === realpathSync(second)) throw new Error("The Python interpreters must differ");

const running = new Set();
let interrupted;
const cancel = signal => {
	interrupted = signal === "SIGINT" ? 130 : 143;
	for(const pid of running)
	{
		try
		{ process.kill(-pid, signal); }
		catch(error)
		{ if(error.code !== "ESRCH") throw error; }
	}
};
process.on("SIGINT", cancel);
process.on("SIGTERM", cancel);
const run = (lane, python) => new Promise(resolve => {
	const temp = mkdtempSync(join(tmpdir(), lane + "-"));
	const start = performance.now();
	const child = spawn("bash", ["scripts/" + suite, lane], {
		detached: true, stdio: "inherit"
		, env: { ...process.env, LEAN_BRIDGE_PYTHON: python, TMPDIR: temp, TMP: temp, TEMP: temp }
	});
	if(child.pid) running.add(child.pid);
	child.on("error", error => console.error(lane, error.message));
	child.on("close", (code, signal) => {
		running.delete(child.pid);
		if(!interrupted && (signal === "SIGINT" || signal === "SIGTERM")) cancel(signal);
		const elapsedMs = Math.round(performance.now() - start);
		console.log("ci-python", JSON.stringify({ suite, lane, elapsedMs, code, signal }));
		rmSync(temp, { recursive: true, force: true });
		resolve(code ?? 1);
	});
});
const results = await Promise.all([run("python311", first), run("python312", second)]);
process.exitCode = interrupted ?? results.find(code => code === 130 || code === 143)
	?? (results.every(code => code === 0) ? 0 : 1);
