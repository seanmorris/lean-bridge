/** @file Check the installed Python surface in a new offline environment per wheel. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { installPythonWheel } from "../../../tests/helpers/python-wheel-install.mjs";

/**
 * Compare a compiled release with its installed documentation and client behavior.
 *
 * @param release - Original verified local package directory.
 * @param name - Expected distribution.
 * @param exercise - Checks against only the installed module.
 * @param moduleName - Python import name, if different from the distribution.
 */
export async function exerciseWheel(release, name, exercise, moduleName = "lean_" + name)
{
	const { receipt, result } = await readVerifiedPackageSetReceipt({
		receiptPath: join(release, "package-set-receipt.json")
	});
	const pkg = receipt.packages.find(p => p.ecosystem === "pypi");
	assert.equal(pkg.name, name);
	const archive = pkg.artifacts[0];
	const root = await mkdtemp(join(tmpdir(), "python-consumer-"));
	try
	{
		const installation = await installPythonWheel({
			root, archive: join(release, archive.path)
			, python: process.env.LEAN_BRIDGE_PYTHON ?? "/usr/bin/python3"
		});
		const { command, python } = installation;
		const run = (exe, args, status = 0) => {
			const p = spawnSync(exe, ["-I", "-B", ...args], {
				cwd: root, env: { PATH: "/unavailable" }, encoding: "utf8", timeout: 120000
			});
			if(p.error) throw p.error;
			assert.equal(p.status, status, p.stdout + p.stderr);
			return p.stdout.trim();
		};
		const checker = process.env.LEAN_BRIDGE_MYPY_PYTHON;
		assert.ok(checker, "Set LEAN_BRIDGE_MYPY_PYTHON to the interpreter with mypy installed");
		const mypy = run(checker, ["-m", "mypy", "--version"]);
		const check = (files, status = 0) => run(checker, [
			"-m", "mypy", "--strict", "--python-executable", command
			, "--no-incremental", ...files
		], status);
		const module = join(root, "venv/lib/python" + python.split(".").slice(0, 2).join("."), "site-packages", moduleName);
		const stub = await readFile(join(module, "__init__.pyi"), "utf8");
		const source = await readFile(join(module, "__init__.py"), "utf8");
		const test = async (code, typed = true) => {
			await writeFile(join(root, "client.py"), code);
			if(typed) check(["client.py"]);
			return run(command, ["client.py"]);
		};
		const reject = async (code, reasons) => {
			await writeFile(join(root, "negative.py"), code);
			const errors = check(["negative.py"], 1);
			for(const reason of reasons) assert.match(errors, reason);
		};
		// Passing a path inside site-packages makes mypy treat unrelated
		// dependencies such as typing_extensions as local source modules.
		await writeFile(join(root, "published.pyi"), stub);
		check(["published.pyi"]);
		return {
			python, mypy, receiptSha256: result.receiptSha256, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, sourceSha256: sha256(source), stubSha256: sha256(stub)
			, ...await exercise({ test, reject, source, stub })
		};
	}
	finally
	{
		await rm(root, { recursive: true, force: true });
	}
}
