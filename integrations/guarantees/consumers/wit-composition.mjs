/** @file Compose two installed Wasmtime packages and reject cross-contract handles. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdtemp, readdir, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { verifyNativeFiles } from "../../../src/build/native-artifacts.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { assertSdkLibraries, prepareSharedSdkBin } from "../../../tests/helpers/sdk-consumer-bin.mjs";

const source = await readFile(new URL("wit-composition.c", import.meta.url), "utf8");
const reports = [];
for(const route of ["ordinary", "reviewed"])
{
	const cwd = await mkdtemp(join(tmpdir(), "compose-wit-"));
	const env = { PATH: "/usr/bin:/bin", LC_ALL: "C" };
	const run = (command, args, input, status = 0) => {
		const task = spawnSync(command, args, { cwd, env, input, encoding: "utf8", timeout: 60000 });
		if(task.error) throw task.error;
		assert.equal(task.status, status, task.stderr);
		return task;
	};
	try
	{
		const names = ["intervals", "bounds"], paths = [], packages = [];
		for(const [index, name] of names.entries())
		{
			const release = resolve(process.argv[index + 2], route, name, "release");
			const { receipt } = await readVerifiedPackageSetReceipt({
				receiptPath: join(release, "package-set-receipt.json")
			});
			const pkg = receipt.packages.find(p => p.ecosystem === "wit-wasi");
			assert.equal(pkg.name, name);
			assert.equal(pkg.artifacts.length, 1);
			run("tar", ["-xzf", join(release, pkg.artifacts[0].path)]);
			const prefix = join(cwd, name);
			await rename(join(cwd, name + "-" + pkg.version + "-wit-wasi"), prefix);
			const manifest = JSON.parse(await readFile(join(prefix, "lean-bridge-package.json"), "utf8"));
			assert.ok(manifest.files["lib/pkgconfig/" + name + "-wit.pc"]);
			assert.equal(manifest.runtimeIdentity, pkg.runtimeIdentity);
			await verifyNativeFiles(prefix, manifest.files);
			paths.push(prefix);
			packages.push(pkg);
		}
		const runtimeIdentity = packages[0].runtimeIdentity;
		assert.ok(runtimeIdentity);
		assert.equal(packages[1].runtimeIdentity, runtimeIdentity);
		const deployment = join(cwd, "deployment");
		const bin = await prepareSharedSdkBin(deployment, paths);
		env.PKG_CONFIG_LIBDIR = paths.map(path => join(path, "lib/pkgconfig")).join(":");
		const flags = run("pkg-config", ["--cflags", "--libs", ...names.map(n => n + "-wit")]).stdout.trim().split(/\s+/u);
		const options = ["-std=c11", "-Wall", "-Wextra", "-Werror", "-UNDEBUG", "-x", "c", "-"];
		const app = join(bin, "client");
		run("cc", [...options, ...flags, "-o", app], source);
		const libraries = [
			"libwasmtime.so"
			, "libleanshared.so"
			, "liblean_bridge_native.so"
			, ...names.map(n => "lib" + n + "_wasmtime.so")
		];
		await assertSdkLibraries(run("ldd", [app]).stdout, deployment, libraries);
		// The WIT loader requires a regular file at each dependency's final
		// path component. Keep its no-follow policy and test both layouts.
		const linked = run(app, [], undefined, 1);
		assert.match(linked.stderr, /WIT package dependency conflict/u);
		const lib = join(deployment, "lib");
		for(const file of await readdir(lib))
		{
			const path = join(lib, file);
			await copyFile(path, path + ".copy");
			await rename(path + ".copy", path);
		}
		await assertSdkLibraries(run("ldd", [app]).stdout, deployment, libraries);
		const output = run(app, []);
		assert.equal(output.stderr, "");
		assert.equal(output.stdout, "Seat 7\n");
		const wrong = source.replace("seats, seat, &number", "seats, row, &number");
		assert.notEqual(wrong, source);
		const negative = run("cc", [...options, ...flags, "-fsyntax-only"], wrong, 1);
		assert.match(negative.stderr, /incompatible type for argument 2 of 'bounds_wasmtime_seat_call'/u);
		reports.push({
			route
			, archives: packages.map(p => p.artifacts[0])
			, runtimeIdentity
			, libraries
			, sourceSha256: sha256(source)
			, wrongTypeRejected: true
			, wrongKeyRejected: true
			, symlinkRejected: true
			, output: output.stdout.trim()
		});
	}
	finally
	{
		await rm(cwd, { recursive: true, force: true });
	}
}
console.log(JSON.stringify(reports, null, 2));
