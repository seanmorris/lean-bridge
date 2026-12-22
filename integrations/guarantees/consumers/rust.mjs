/** @file Compile and run a clean offline Rust consumer against each authenticated Cargo archive. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";

const name = process.argv[3] ?? "intervals";
assert.ok(["intervals", "borrow", "transfer"].includes(name));
const root = resolve(process.argv[2]);
const guide = await readFile(new URL("../../../docs/consume/rust.md", import.meta.url), "utf8");
const example = guide.split("### Check an interval before calculating its width")[1]
	.split("```rust\n")[1].split("```")[0];
const checkOwnership = async ({ run, text, api, route, path, parameter }) => {
	const borrow = name === "borrow";
	const operation = borrow ? "transfer_ticket" : "retain_ticket";
	const type = borrow ? "Value<Ticket>" : "Ticket";
	assert.ok(api.includes("pub fn " + operation + "(" + parameter + ": &mut " + type + ")"));
	assert.ok(api.includes("pub fn " + operation + "(" + parameter + ": &" + type + ")"));
	const docs = await text("target/doc/" + name + "/fn." + operation + ".html");
	assert.ok(docs.includes("Once Lean receives " + parameter));
	const check = await text("target/doc/" + name + "/checked/fn." + operation + ".html");
	assert.ok(check.includes("A successful check does not keep a borrow alive."));
	if(borrow)
	{
		const view = await text("target/doc/borrow/fn.retain_ticket.html");
		const owner = route === "ordinary" ? "ticket" : "owner0";
		assert.ok(view.includes("The result borrows from " + owner));
	}
	const negative = [
		["let y = x; drop(x);", "E0382"]
		, ["let _ = " + name + "::" + operation + "(&x);", "E0308"]
		, ["std::thread::spawn(move || drop(x));", "E0277"]
	];
	for(const [probe, reason] of negative)
	{
		const source = "fn main() { let x = " + name + "::new_ticket(&42u32.into(), \"test\").unwrap(); "
			+ probe + " }\n";
		await writeFile(path("src/main.rs"), source);
		run("cargo", ["check", "--offline", "--locked"], reason);
	}
	return negative;
};

const checkIntervals = async ({ run, text, api, path, parameter }) => {
	assert.ok(!api.includes("arg0[*]"));
	assert.ok(api.includes("pub fn width(" + parameter + ": &Interval)"));
	assert.ok(api.includes("pub fn try_new(" + parameter + ": &'a Interval)"));
	const docs = await text("target/doc/intervals/fn.width.html");
	for(const hint of ["Return the distance between the endpoints."
		, "Intervals.lean:"
		, "Building " + parameter + " with Intervals.make — Intervals.keeps"
		, "Calling width — Intervals.distance"
		, "struct.WidthInput.html#method.try_new"])
		assert.ok(docs.includes(hint), hint);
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
	return negative;
};

const routes = process.argv[4] ? [process.argv[4]] : ["ordinary", "reviewed"];
const reports = [];
for(const route of routes)
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const release = join(root, route, name, "release");
	const receiptPath = join(release, "package-set-receipt.json");
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
	const pkg = receipt.packages.find(p => p.ecosystem === "cargo");
	assert.equal(pkg.name, name);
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
				, CARGO_INCREMENTAL: "0", CARGO_PROFILE_DEV_DEBUG: "0"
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
		const intervals = name === "intervals";
		const operation = intervals ? "width" : name === "borrow" ? "transferTicket" : "retainTicket";
		const parameter = {
			intervals: ["value", "interval"], borrow: ["value", "owner0"]
			, transfer: ["ticket", "arg0"]
		}[name][Number(route === "reviewed")];
		const fn = ir.declarations.find(entry => entry.name === operation);
		assert.equal(fn.source.extensions["lean-lang.org/parameter-names"][0], parameter);
		await mkdir(path("src"));
		await writeFile(path("Cargo.toml"), `[package]
name = "client"
version = "0.1.0"
edition = "2024"
[dependencies]
${name} = { path = "./${base}" }
`);
		const client = await readFile(new URL(name + ".rs", import.meta.url), "utf8");
		await writeFile(path("src/main.rs"), client);
		run("cargo", ["doc", "--offline", "--no-deps", "--package", pkg.name]);
		const output = run("cargo", ["run", "--locked", "--offline"]);
		assert.equal(output, {
			intervals: "interval.reversed [1, 2, hi] recovered=7,0,2"
			, borrow: "rejected=borrow,ancestor expired=true retained=42 closure=42"
			, transfer: "rejected=duplicate expired=true retained=42 callbacks=1"
		}[name]);
		const inspect = intervals ? checkIntervals : checkOwnership;
		const negative = await inspect({ run, text, api, route, path, parameter });
		reports.push({
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, apiSha256: sha256(api), clientSha256: sha256(client)
			, ...intervals ? { guideExampleSha256: sha256(example) } : { name }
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
