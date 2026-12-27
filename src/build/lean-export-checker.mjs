/**
 * Reuse the bridge's executable checker, never its answers or the project's interfaces.
 *
 * @file
 */
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { sha256 } from "../capsule/node.mjs";
import { processBuildRunner } from "./process-runner.mjs";

// An .olean is executable code. Its expected digest belongs here, not in a
// writable cache manifest. A different toolchain or source uses --run as before.
const pin = {
	commit: "6be762c4573d467cf3159beda61a8e74cc269a36"
	, source: "bbe2f1ba7eeda19b0a0abd46058d46fc3257a1fd90e5378a9d6c2409561d5315"
	, module: "76aaffe9325f67f65827c0cfa996231892e0fb810ad1937427355a4f7068fa67"
};

const readModule = async path => {
	const file = await lstat(path);
	if(!file.isFile() || file.size > 32 * 1024 * 1024) return null;
	const bytes = await readFile(path);
	return sha256(bytes) === pin.module ? bytes : null;
};

const publish = async (path, bytes) => {
	const parent = dirname(path);
	await mkdir(parent, { recursive: true, mode: 0o700 });
	const staging = await mkdtemp(join(parent, "publish-"));
	try
	{
		const file = join(staging, "NativeExports.olean");
		await writeFile(file, bytes, { flag: "wx", mode: 0o400 });
		await rename(file, path);
	} finally
	{ await rm(staging, { recursive: true, force: true }); }
};

/**
 * Run a fresh export check. Do not alter the command contract of injected
 * runners. The setup file resolves only the checker import; the request's
 * modules still resolve from the original, freshly compiled LEAN_PATH.
 *
 * @param runner - Build transport selected by the caller.
 * @param request - Ordinary Lean --run invocation and its cancellation policy.
 */
export const runExportChecker = async (runner, request) => {
	const source = () => runner.capture(request);
	const { command, args: [, checker, mode, input], env, signal } = request;
	if(runner !== processBuildRunner || process.platform !== "linux" || process.arch !== "x64"
		|| process.env.LEAN_BRIDGE_EXPORT_CHECKER_CACHE === "off"
		|| sha256(await readFile(checker)) !== pin.source) return source();

	const working = await mkdtemp(join(tmpdir(), "lean-bridge-checker-"));
	try
	{
		// Never let an author module take part in compiling the checker.
		const clean = { ...request, cwd: working, env: { PATH: dirname(command), LEAN_SYSROOT: env.LEAN_SYSROOT, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } };
		const version = await runner.capture({ ...clean, args: ["--githash"] });
		if(version.stdout.trim() !== pin.commit) return await source();
		const base = process.env.XDG_CACHE_HOME;
		const home = base && isAbsolute(base) ? base : join(homedir(), ".cache");
		const path = join(home, "lean-bridge", "checkers", sha256(await readFile(command)), pin.module + ".olean");
		const modulePath = join(working, "NativeExports.olean");
		const hit = await readModule(path).catch(() => null);
		if(hit)
			await writeFile(modulePath, hit, { flag: "wx", mode: 0o400 });
		else
		{
			await runner.capture({ ...clean, args: ["-j1", "-R", dirname(checker), "-o", modulePath, checker] });
			const bytes = await readModule(modulePath);
			if(!bytes) return await source();
			// Read-only or quota-limited caches must not prevent a checked build.
			await publish(path, bytes).catch(() => {});
		}

		signal?.throwIfAborted();
		const driver = join(working, "Check.lean"), setup = join(working, "setup.json");
		await writeFile(driver, "import NativeExports\n", { flag: "wx", mode: 0o400 });
		const header = { name: "LeanBridgeCheck"
			, isModule: false
			// Lean.ImportArtifacts separates the .olean paths from optional IR files.
			, importArts: { NativeExports: [[modulePath], []] }
			, plugins: []
			, dynlibs: []
			, options: {} };
		await writeFile(setup, JSON.stringify(header), { flag: "wx", mode: 0o400 });
		return await runner.capture({ ...request, args: ["--setup=" + setup, "--run", driver, mode, input] });
	} finally
	{ await rm(working, { recursive: true, force: true }); }
};
