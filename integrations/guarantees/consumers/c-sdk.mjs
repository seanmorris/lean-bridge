/** @file Exercise the actual installed C headers and libraries in an offline C11 application. */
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
 */
export async function exerciseSdk(release, name, libraries, exercise)
{
	const { receipt, result } = await readVerifiedPackageSetReceipt({
		receiptPath: join(release, "package-set-receipt.json")
	});
	const pkg = receipt.packages.find(p => p.ecosystem === "c");
	assert.equal(pkg.name, name);
	assert.equal(pkg.artifacts.length, 1);
	const workspace = await mkdtemp(join(tmpdir(), name + "-c-"));
	const env = { PATH: "/usr/bin:/bin", LC_ALL: "C" };
	const run = (command, args, status = 0) => {
		const task = spawnSync(command, args, { cwd: workspace, env, encoding: "utf8", timeout: 60_000 });
		if(task.error) throw task.error;
		assert.equal(task.status, status, task.stderr);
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
		assert.equal(manifest.pkgConfig, name);
		assert.equal(manifest.bindingIrSha256, receipt.profiles[0].bindingIrSha256);
		const delivery = ["native-c-io-v1", "native-c-task-v1"].includes(pkg.profile);
		const gmp = delivery ? manifest.exactIntegers : manifest.ownedValues || libraries.some(lib => lib.endsWith("_gmp.so"));
		const ir = JSON.parse(await text(join(sdk, "share/lean-bridge", delivery ? "" : "component", "binding-ir.json")));
		const components = Object.keys(manifest.files).filter(path => /^lib\/libcomponent_\w+\.so$/u.test(path));
		if(manifest.ownedValues) assert.equal(components.length, 1);

		env.PKG_CONFIG_PATH = join(sdk, "lib/pkgconfig");
		const flags = run("pkg-config", ["--cflags", "--libs", manifest.pkgConfig]).stdout.trim().split(/\s+/);
		const options = ["-std=c11", "-Wall", "-Wextra", "-Werror"];
		const bin = await prepareSdkBin(join(workspace, "deployment"), sdk);
		const build = async (program, source, status = 0, defines = []) => {
			const file = program + ".c", exe = join(bin, program);
			await writeFile(join(workspace, file), source);
			run("cc", [...options, ...defines, file, ...flags, "-pthread", ...delivery ? ["-ldl"] : [], "-o", exe]);
			await assertSdkLibraries(run("ldd", [exe]).stdout, sdk, [
				...libraries, ...components.map(path => path.slice(4))
				, ...gmp ? ["libgmp.so.10"] : []
				, "liblean_bridge_native.so", "libleanshared.so"
			]);
			const app = run(exe, [], status);
			assert.equal(app.stderr, "");
			return app.stdout.trim();
		};
		const reject = async source => {
			await writeFile(join(workspace, "wrong.c"), source);
			const probe = run("cc", [...options, "-fsyntax-only", "wrong.c", ...flags], 1);
			assert.match(probe.stderr, /wrong\.c/);
			assert.match(probe.stderr, /incompatible type|incompatible pointer type/);
		};
		return await exercise({ sdk, ir, manifest, pkg, result, build, reject });
	}
	finally
	{
		await rm(workspace, { recursive: true, force: true });
	}
}
