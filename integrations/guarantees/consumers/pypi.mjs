/** @file Check the installed Python surface in a new offline environment per wheel. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { installPythonWheel } from "../../../tests/helpers/python-wheel-install.mjs";
import { runCopied } from "../../../tests/helpers/copied-fixture-install.mjs";

/**
 * Compare installed help with the stubs, including functions wrapped by a binding.
 *
 * @param name - Module name without its lean_ prefix.
 */
export const signatureProbe = name => `import ast, inspect, json
from pathlib import Path
import lean_${name} as api

tree = ast.parse(Path(api.__file__).with_suffix(".pyi").read_text())
docs = {}
for item in tree.body:
    if not isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
        continue
    func = getattr(api, item.name)
    assert inspect.iscoroutinefunction(inspect.unwrap(func)) == isinstance(item, ast.AsyncFunctionDef)
    params = inspect.signature(func).parameters
    assert list(params) == [arg.arg for arg in item.args.args + item.args.kwonlyargs]
    assert all(params[arg.arg].kind == inspect.Parameter.KEYWORD_ONLY for arg in item.args.kwonlyargs)
    doc = ast.get_docstring(item, clean=False)
    assert doc and doc == func.__doc__, item.name
    assert item.name == "bind_hosts" or "Lean: " in doc
    docs[item.name] = doc
print(json.dumps(docs))
`;

// pip must find the pinned runtime automatically from the component's metadata.
const installWithRuntime = async (root, release, python, pkg, runtime) => {
	const command = join(root, "venv/bin/python");
	await runCopied(python, ["-I", "-m", "venv", join(root, "venv")], root);
	const pip = ["-I", "-m", "pip", "--isolated", "--disable-pip-version-check"];
	await runCopied(command, [
		...pip, "install", "--no-index", "--find-links", join(release, "archives")
		, "--only-binary=:all:", "--no-cache-dir", "--no-compile"
		, "--report", "installed.json", pkg.name + "==" + pkg.version
	], root);
	const { install } = JSON.parse(await readFile(join(root, "installed.json"), "utf8"));
	assert.equal(install.length, 2);
	for(const expected of [pkg, runtime])
	{
		const item = install.find(i => i.metadata.name === expected.name);
		assert.equal(item.requested, expected === pkg);
		assert.equal(item.metadata.version, expected.version);
		assert.equal(item.download_info.archive_info.hashes.sha256, expected.artifacts[0].sha256);
	}
	await runCopied(command, [...pip, "check"], root);
	const version = await runCopied(command, ["-I", "-c", "import platform; print(platform.python_version())"], root);
	return { command, python: version.stdout.trim() };
};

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
	const pkg = receipt.packages.find(p => p.ecosystem === "pypi" && p.name === name);
	const runtime = receipt.packages.find(p => p.ecosystem === "pypi" && p.role === "runtime");
	assert.equal(pkg.name, name);
	const archive = pkg.artifacts[0];
	const root = await mkdtemp(join(tmpdir(), "python-consumer-"));
	try
	{
		const interpreter = process.env.LEAN_BRIDGE_PYTHON ?? "/usr/bin/python3";
		const installation = runtime ? await installWithRuntime(root, release, interpreter, pkg, runtime)
			: await installPythonWheel({ root, archive: join(release, archive.path), python: interpreter });
		const { command, python } = installation;
		const run = (exe, args, status = 0) => {
			const p = spawnSync(exe, ["-I", "-B", ...args], {
				cwd: root, env: { PATH: "/unavailable", LEAN_NUM_THREADS: "1" }
				, encoding: "utf8", timeout: 120000
			});
			if(p.error) throw p.error;
			if(status === null) return p;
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
		const test = async (code, typed = true, observer = null) => {
			await writeFile(join(root, "client.py"), code);
			if(typed) check(["client.py"]);
			if(observer)
			{
				await writeFile(join(root, "observe.py"), observer);
				return run(command, ["-c", "import runpy, sys; sys.path.append('.'); runpy.run_path('client.py', run_name='__main__')"]);
			}
			return run(command, ["client.py"]);
		};
		const reject = async (code, reasons) => {
			await writeFile(join(root, "negative.py"), code);
			const errors = check(["negative.py"], 1);
			for(const reason of reasons) assert.match(errors, reason);
		};
		const diagnose = async code => {
			await writeFile(join(root, "negative.py"), code);
			const probe = check(["--output=json", "negative.py"], null);
			assert.equal(probe.stderr, "");
			const diagnostics = probe.stdout.trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
				.filter(d => d.severity !== "note")
				.map(d => ({
					file: d.file
					, line: d.line
					, column: d.column + 1
					, code: d.severity === "error" ? d.code : d.severity
				}));
			return { file: "negative.py", status: probe.status, diagnostics };
		};
		// Passing a path inside site-packages makes mypy treat unrelated
		// dependencies such as typing_extensions as local source modules.
		const hostTypes = stub.includes("from .host_types import ") ? await readFile(join(module, "host_types.py"), "utf8") : null;
		await mkdir(join(root, "published"));
		await writeFile(join(root, "published/__init__.pyi"), stub);
		if(hostTypes) await writeFile(join(root, "published/host_types.py"), hostTypes);
		check(["published"]);
		return {
			python, mypy, receiptSha256: result.receiptSha256
			, archives: runtime ? [...pkg.artifacts, ...runtime.artifacts] : pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, sourceSha256: sha256(source), stubSha256: sha256(stub)
			, ...hostTypes ? { hostTypesSha256: sha256(hostTypes) } : {}
			, ...await exercise({ test, reject, diagnose, source, stub })
		};
	}
	finally
	{
		await rm(root, { recursive: true, force: true });
	}
}
