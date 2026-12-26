/** @file Exercise installed headers and libraries in offline C11 and C++20 applications. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyNativeFiles } from "../../../src/build/native-artifacts.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { assertSdkLibraries, prepareSdkBin } from "../../../tests/helpers/sdk-consumer-bin.mjs";

const text = file => readFile(file, "utf8");

/**
 * Install a verified archive in a fresh directory and check the libraries each client loads.
 *
 * @param release - Directory containing the package set receipt.
 * @param name - Expected pkg-config name.
 * @param libraries - Package-specific libraries to verify in addition to the runtime.
 * @param exercise - Client checks to run before removing the installation.
 * @param language - Target and compiler to use for the client.
 */
export async function exerciseSdk(release, name, libraries, exercise, language = "c")
{
	assert.ok(["c", "cpp", "wit-wasi"].includes(language));
	const cpp = language === "cpp", wit = language === "wit-wasi", compiler = cpp ? "c++" : "cc";
	const { receipt, result } = await readVerifiedPackageSetReceipt({
		receiptPath: join(release, "package-set-receipt.json")
	});
	const pkg = receipt.packages.find(p => p.ecosystem === language);
	assert.equal(pkg.name, name);
	assert.equal(pkg.artifacts.length, 1);
	const workspace = await mkdtemp(join(tmpdir(), name + "-c-"));
	const env = { PATH: "/usr/bin:/bin", LC_ALL: "C" };
	const run = (command, args, status = 0) => {
		const task = spawnSync(command, args, { cwd: workspace, env, encoding: "utf8", timeout: 60_000 });
		if(task.error) throw task.error;
		if(status !== null) assert.equal(task.status, status, task.stderr);
		return task;
	};
	try
	{
		run("tar", ["-xzf", join(release, pkg.artifacts[0].path)]);
		const paths = await readdir(workspace);
		assert.equal(paths.length, 1);
		const sdk = join(workspace, "relocated");
		await rename(join(workspace, paths[0]), sdk);
		const manifest = JSON.parse(await text(join(sdk, "lean-bridge-package.json")));
		await verifyNativeFiles(sdk, manifest.files);
		const coordinate = wit ? name + "-wit" : name;
		if(wit && manifest.kind === "lean-bridge-ordinary-wit-package" && !Object.hasOwn(manifest, "pkgConfig"))
			assert.ok(manifest.files["lib/pkgconfig/" + coordinate + ".pc"]);
		else assert.equal(manifest.pkgConfig, coordinate);
		assert.equal(manifest.bindingIrSha256, receipt.profiles[0].bindingIrSha256);
		const delivery = ["native-" + language + "-io-v1", "native-" + language + "-task-v1"].includes(pkg.profile);
		const gmp = delivery ? !cpp && manifest.exactIntegers : manifest.ownedValues || libraries.some(lib => lib.endsWith("_gmp.so"));
		const ir = JSON.parse(await text(join(sdk, "share/lean-bridge", delivery ? "" : "component", "binding-ir.json")));
		const components = Object.keys(manifest.files).filter(path => /^lib\/libcomponent_\w+\.so$/u.test(path));
		if(manifest.ownedValues) assert.equal(components.length, 1);

		env.PKG_CONFIG_PATH = join(sdk, "lib/pkgconfig");
		const flags = run("pkg-config", ["--cflags", "--libs", coordinate]).stdout.trim().split(/\s+/);
		const options = [cpp ? "-std=c++20" : "-std=c11", "-Wall", "-Wextra", "-Werror"];
		const bin = await prepareSdkBin(join(workspace, "deployment"), sdk);
		const build = async (program, source, status = 0, defines = []) => {
			const file = program + "." + (wit ? "c" : language), exe = join(bin, program);
			await writeFile(join(workspace, file), source);
			run(compiler, [...options, ...defines, file, ...flags, "-pthread", ...delivery ? ["-ldl"] : [], "-o", exe]);
			await assertSdkLibraries(run("ldd", [exe]).stdout, sdk, [
				...libraries
				, ...wit ? ["libwasmtime.so"] : []
				, ...components.map(path => path.slice(4))
				, ...gmp ? ["libgmp.so.10"] : []
				, "liblean_bridge_native.so", "libleanshared.so"
			]);
			const app = run(exe, [], status);
			assert.equal(app.stderr, "");
			return app.stdout.trim();
		};
		const reject = async (source, expected = /incompatible type|incompatible pointer type/) => {
			const file = "wrong." + (wit ? "c" : language);
			await writeFile(join(workspace, file), source);
			const probe = run(compiler, [...options, "-fsyntax-only", file, ...flags], 1);
			assert.ok(probe.stderr.includes(file));
			assert.match(probe.stderr, expected);
		};
		const diagnose = async source => {
			const file = cpp ? "invalid.cpp" : "invalid.c";
			await writeFile(join(workspace, file), source);
			const probe = run(compiler, [...options, "-fsyntax-only", "-fdiagnostics-format=json", file, ...flags], null);
			return { file, status: probe.status, errors: JSON.parse(probe.stderr) };
		};
		return await exercise({ sdk, ir, manifest, pkg, result, build, reject, diagnose });
	}
	finally
	{
		await rm(workspace, { recursive: true, force: true });
	}
}
