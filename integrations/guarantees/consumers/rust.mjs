/** @file Compile and run a clean offline Rust consumer against each authenticated Cargo archive. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";

const root = resolve(process.argv[2]);
const guide = await readFile(new URL("../../../docs/consume/rust.md", import.meta.url), "utf8");
const example = guide.split("### Check an interval before calculating its width")[1]
	.split("```rust\n")[1].split("```")[0];
const reports = [];
for(const route of ["ordinary", "reviewed"])
{
	const release = join(root, route, "intervals/release");
	const receiptPath = join(release, "package-set-receipt.json");
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
	const pkg = receipt.packages.find(p => p.ecosystem === "cargo");
	assert.equal(pkg.name, "intervals");
	assert.equal(pkg.version, "1.0.0");
	const base = pkg.name + "-" + pkg.version;
	const archive = "archives/" + base + ".crate";
	assert.deepEqual(pkg.artifacts.map(x => x.path), [archive]);
	const cwd = await mkdtemp(join(tmpdir(), "rust-client-"));
	const path = file => join(cwd, file);
	const text = file => readFile(path(file), "utf8");
	const run = (command, args, failure) => {
		const task = spawnSync(command, args, {
			cwd, encoding: "utf8", timeout: 120_000
			, env: {
				PATH: process.env.PATH, CARGO_HOME: process.env.CARGO_HOME
				, HOME: cwd
				, CARGO_NET_OFFLINE: "true", CARGO_BUILD_JOBS: "1"
				, RUSTDOCFLAGS: "-Dwarnings"
			}
		});
		if(task.error) throw task.error;
		assert.equal(task.signal, null, command + " terminated: " + task.signal);
		assert.equal(task.status, failure ? 101 : 0, task.stderr);
		if(failure) assert.match(task.stderr, new RegExp("error\\[" + failure + "\\]"));
		return task.stdout.trim();
	};
	try
	{
		run("tar", ["-xzf", join(release, archive)]);
		const api = await text(base + "/src/lib.rs");
		const ir = JSON.parse(await text(base + "/lean-bridge/component/binding-ir.json"));
		const parameter = route === "ordinary" ? "value" : "interval";
		const fn = ir.declarations.find(entry => entry.name === "width");
		assert.equal(fn.source.extensions["lean-lang.org/parameter-names"][0], parameter);
		assert.ok(!api.includes("arg0[*]"));
		assert.ok(api.includes("pub fn width(" + parameter + ": &Interval)"));
		assert.ok(api.includes("pub fn try_new(" + parameter + ": &'a Interval)"));
		await mkdir(path("src"));
		await writeFile(path("Cargo.toml"), `[package]
name = "client"
version = "0.1.0"
edition = "2024"
[dependencies]
intervals = { path = "./${base}" }
`);
		const client = await readFile(new URL("intervals.rs", import.meta.url), "utf8");
		await writeFile(path("src/main.rs"), client);
		run("cargo", ["doc", "--offline", "--no-deps", "--package", pkg.name]);
		const docs = await text("target/doc/intervals/fn.width.html");
		for(const hint of ["Return the distance between the endpoints."
			, "Intervals.lean:"
			, "Building " + parameter + " with Intervals.make — Intervals.keeps"
			, "Calling width — Intervals.distance"
			, "struct.WidthInput.html#method.try_new"])
			assert.ok(docs.includes(hint), hint);
		const output = run("cargo", ["run", "--locked", "--offline"]);
		assert.equal(output, "interval.reversed [1, 2, hi] recovered=7,0,2");
		await writeFile(path("src/main.rs"), example);
		assert.equal(run("cargo", ["run", "--locked", "--offline"]), "Width: 7");
		const swapped = example.replace("lo: 3u32.into(), hi: 10u32", "lo: 10u32.into(), hi: 3u32");
		await writeFile(path("src/main.rs"), swapped);
		assert.equal(run("cargo", ["run", "--locked", "--offline"]), 'interval.reversed: [Field("hi")]');
		const negative = [
			["let _ = WidthInput(&x);", "E0423"]
			, ["let _ = WidthInput::try_new(&7u32);", "E0308"]
			, ["let v = WidthInput::try_new(&x).unwrap(); x.hi = 0u32.into(); let _ = v.call();", "E0506"]
			, ["let v = WidthInput::try_new(&x).unwrap(); drop(x); let _ = v.call();", "E0505"]
		];
		for(const [probe, reason] of negative)
		{
			const source = "use intervals::{Interval, checked::WidthInput};\nfn main() {\n"
				+ "let mut x = Interval { lo: 3u32.into(), hi: 10u32.into() };\n" + probe + "\n}\n";
			await writeFile(path("src/main.rs"), source);
			run("cargo", ["check", "--offline", "--locked"], reason);
		}
		reports.push({
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, apiSha256: sha256(api), clientSha256: sha256(client)
			, guideExampleSha256: sha256(example)
			, rustc: run("rustc", ["--version"])
			, rejected: negative.map(row => row[1]), output
		});
	}
	finally
	{
		await rm(cwd, { recursive: true, force: true });
	}
}
console.log(JSON.stringify(reports, null, 2));
