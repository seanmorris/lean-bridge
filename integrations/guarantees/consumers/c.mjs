/** @file Exercise the actual installed C headers and libraries in an offline C11 application. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { verifyNativeFiles } from "../../../src/build/native-artifacts.mjs";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { assertSdkLibraries, prepareSdkBin } from "../../../tests/helpers/sdk-consumer-bin.mjs";

const text = file => readFile(file, "utf8");
const guide = await text(new URL("../../../docs/consume/c.md", import.meta.url));
const snippet = guide.split("## Check an interval before calculating its width\n")[1]
	.split("```c\n")[1].split("```")[0];
const client = await text(new URL("intervals.c", import.meta.url));
const reports = [];
const routes = process.argv[3] ? [process.argv[3]] : ["ordinary", "reviewed"];
for(const route of routes)
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = resolve(process.argv[2], route, "intervals/release");
	const { receipt, result } = await readVerifiedPackageSetReceipt({
		receiptPath: join(release, "package-set-receipt.json")
	});
	const pkg = receipt.packages.find(p => p.ecosystem === "c");
	assert.equal(pkg.name, "intervals");
	assert.equal(pkg.artifacts.length, 1);
	const workspace = await mkdtemp(join(tmpdir(), "intervals-c-"));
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
		assert.equal(manifest.pkgConfig, "intervals");
		assert.equal(manifest.bindingIrSha256, receipt.profiles[0].bindingIrSha256);
		const ir = JSON.parse(await text(join(sdk, "share/lean-bridge/component/binding-ir.json")));
		const parameter = route === "ordinary" ? "value" : "interval";
		const width = ir.declarations.find(d => d.name === "width");
		assert.deepEqual(width.source.extensions["lean-lang.org/parameter-names"], [parameter]);
		const header = await text(join(sdk, "include/intervals.h"));
		for(const token of [
			"Return the distance between the endpoints.", "Intervals.lean:"
			, ...["ordered", "accepts", "keeps"].map(name =>
				"Building " + parameter + " with Intervals.make — Intervals." + name)
			, "Calling width — Intervals.distance"
			, "intervals_width(intervals_interval const* " + parameter + ","
			, "intervals_width_try_new(intervals_interval const* " + parameter + ","
			, "intervals_widths_try_new(intervals_array_array_lean_intervals_interval_span const* rows,"
		]) assert.ok(header.includes(token), token);
		env.PKG_CONFIG_PATH = join(sdk, "lib/pkgconfig");
		const flags = run("pkg-config", ["--cflags", "--libs", manifest.pkgConfig]).stdout.trim().split(/\s+/);
		const options = ["-std=c11", "-Wall", "-Wextra", "-Werror"];
		const bin = await prepareSdkBin(join(workspace, "deployment"), sdk);
		const build = async (name, source, status = 0) => {
			const file = name + ".c", exe = join(bin, name);
			await writeFile(join(workspace, file), source);
			run("cc", [...options, file, ...flags, "-pthread", "-o", exe]);
			await assertSdkLibraries(run("ldd", [exe]).stdout, sdk, [
				"libintervals_gmp.so", "libintervals.so", "libgmp.so.10"
				, "liblean_bridge_native.so", "libleanshared.so"
			]);
			const app = run(exe, [], status);
			assert.equal(app.stderr, "");
			return app.stdout.trim();
		};
		assert.equal(await build("example", snippet), "Width: 7");
		const reversed = snippet.replace("range.lo, 3", "range.lo, 10").replace("range.hi, 10", "range.hi, 3");
		assert.equal(await build("reversed", reversed, 1), 'interval.reversed at ["hi"]');
		const output = await build("client", client);
		assert.equal(output, 'interval.reversed [1,2,"hi"] widths=7,0,2');
		const wrong = [
			"intervals_width_call(table, NULL, NULL)"
			, "intervals_width_try_new(NULL, &table, NULL, NULL)"
			, "intervals_width_drop(&table)"
		];
		for(const expression of wrong)
		{
			const source = '#include <intervals.h>\nvoid bad(intervals_widths_input table) { (void)' + expression + '; }\n';
			await writeFile(join(workspace, "wrong.c"), source);
			const probe = run("cc", [...options, "-fsyntax-only", "wrong.c", ...flags], 1);
			assert.match(probe.stderr, /wrong\.c/);
			assert.match(probe.stderr, /incompatible type|incompatible pointer type/);
		}
		reports.push({
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts, bindingIrSha256: manifest.bindingIrSha256
			, headerSha256: sha256(header), clientSha256: sha256(client)
			, guideExampleSha256: sha256(snippet), rejected: wrong, output
		});
	}
	finally
	{
		await rm(workspace, { recursive: true, force: true });
	}
}
console.log(JSON.stringify(reports, null, 2));
