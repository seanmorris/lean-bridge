/** @file Compile and run a clean offline Rust consumer against each authenticated Cargo archive. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { collectChecks, rejectionInventory } from "./rejection-inventory.mjs";

const audit = process.argv[2] === "--audit";
const examples = ["intervals", "borrow", "transfer", "callbacksubtypes"];
// Rust reports each non-Send field separately, at the same thread::spawn call.
const threadConstraints = {
	borrow: { storage: "Rc<borrow::OwnedValueStorage<Resource<OwnedIdentity>>>" }
	, transfer: { pointer: "*mut c_void", lease: "Rc<transfer::owned_runtime::Lease>" }
	, callbacksubtypes: { pointer: "*const ()", marker: "Rc<()>" }
};
const guide = await readFile(new URL("../../../docs/consume/rust.md", import.meta.url), "utf8");
const checkOwnership = async ({ reject, text, api, route, name, parameter }) => {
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
		["let y = x; drop(x);", "E0382", "useAfterMove"]
		, ["let _ = " + name + "::" + operation + "(&x);", "E0308", "immutableTicket"]
		, ["std::thread::spawn(move || drop(x));", "E0277", "sendTicket"]
	];
	for(const [probe, reason, position] of negative)
	{
		const source = "fn main() {\nlet x = " + name + "::new_ticket(&42u32.into(), \"test\").unwrap();\n"
			+ probe + "\n}\n";
		await reject(source, reason, operation + "." + position, 3);
	}
	return negative;
};

const checkCallbacks = async ({ run, text, api, path, parameter, reject, example }) => {
	assert.ok(api.includes("pub fn call_host(" + parameter + ": WithRecovery<"));
	assert.ok(api.includes("pub fn validate_call_host(" + parameter + ": &WithRecovery<"));
	const docs = await text("target/doc/callbacksubtypes/fn.call_host.html");
	assert.ok(docs.includes("Lean checks the fallback before the callback runs."));
	const checked = await text("target/doc/callbacksubtypes/checked/fn.validate_call_host.html");
	assert.ok(checked.includes("without running the callback"));
	const closure = await text("target/doc/callbacksubtypes/struct.LeanClosure.html");
	assert.ok(closure.includes("method.call_checked"));
	await writeFile(path("src/main.rs"), example);
	assert.equal(run("cargo", ["run", "--locked", "--offline"]), "validation.callback.result");
	// Keep exercising the original API, with just the installed crate name aliased.
	const fixture = new URL("../../../tests/fixtures/callback-subtype-consumers/rust.rs", import.meta.url);
	const original = await readFile(fixture, "utf8");
	await writeFile(path("src/main.rs"), "extern crate callbacksubtypes as callback_subtypes;\n" + original);
	assert.equal(run("cargo", ["run", "--locked", "--offline"]), "callback-subtype-language-ok:17");
	const negative = [
		["std::thread::spawn(move || drop(f));", "E0277", "sendClosure"]
		, ["let _ = f.call_checked(1u32);", "E0308", "wrongArgument"]
		, ["let other = f; drop(f);", "E0382", "useAfterMove"]
	];
	for(const [probe, reason, position] of negative)
	{
		const source = "fn main() {\nlet f = callbacksubtypes::make_closure(&0u32.into()).unwrap();\n"
			+ probe + "\n}\n";
		await reject(source, reason, "closure." + position, 3);
	}
	return negative;
};

const checkIntervals = async ({ run, text, api, path, parameter, reject, example }) => {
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
		["let _ = WidthInput(&x);", "E0423", "privateConstructor"]
		, ["let _ = WidthInput::try_new(&7u32);", "E0308", "wrongArgument"]
		, ["let v = WidthInput::try_new(&x).unwrap(); x.hi = 0u32.into(); let _ = v.call();", "E0506", "mutateBorrow"]
		, ["let v = WidthInput::try_new(&x).unwrap(); drop(x); let _ = v.call();", "E0505", "moveBorrow"]
	];
	for(const [probe, reason, position] of negative)
	{
		const source = "use intervals::{Interval, checked::WidthInput};\nfn main() {\n"
			+ "let mut x = Interval { lo: 3u32.into(), hi: 10u32.into() };\n" + probe + "\n}\n";
		await reject(source, reason, "width." + position, 4);
	}
	return negative;
};

const exercise = async (root, name, route) => {
	assert.ok(examples.includes(name));
	const callbacks = name === "callbacksubtypes";
	const heading = callbacks ? "#### Find a rejected callback value" : "### Check an interval before calculating its width";
	const example = guide.split(heading)[1].split("```rust\n")[1].split("```")[0];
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
	const invoke = (command, args) => {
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
		return task;
	};
	const run = (command, args) => {
		const task = invoke(command, args);
		assert.equal(task.status, 0, task.stderr);
		return task.stdout.trim();
	};
	const issues = [], observed = [];
	const reject = async (source, code, position, line) => {
		const file = "src/main.rs";
		await writeFile(path(file), source);
		const task = invoke("cargo", ["check", "--offline", "--locked", "--message-format=json"]);
		const diagnostics = [];
		for(const row of task.stdout.trim().split("\n").filter(Boolean))
		{
			const event = JSON.parse(row);
			if(event.reason !== "compiler-message" || event.message.level !== "error") continue;
			const span = event.message.spans.find(s => s.is_primary);
			diagnostics.push({
				file: span?.file_name
				, line: span?.line_start
				, column: span?.column_start
				, code: event.message.code?.code
				, ...code === "E0277" ? {
					reason: event.message.message.replace(/OwnedIdentity[0-9a-f]{20}>/u, "OwnedIdentity>")
				} : {}
			});
		}
		const control = { position, line, code, source: source.split("\n")[line - 1] };
		const controls = code !== "E0277" ? [control] : Object.entries(threadConstraints[name]).map(([field, type]) => ({
			...control
			, position: position + "." + field
			, reason: "`" + type + "` cannot be sent between threads safely"
		}));
		const result = rejectionInventory({ file, controls, diagnostics, status: task.status, expectedStatus: 101 });
		issues.push(...result.issues);
		observed.push(...result.observed);
	};
	try
	{
		run("tar", ["-xzf", join(release, archive)]);
		const api = await text(base + "/src/lib.rs");
		const ir = JSON.parse(await text(base + "/lean-bridge/component/binding-ir.json"));
		const intervals = name === "intervals";
		const operation = { intervals: "width", borrow: "transferTicket", transfer: "retainTicket", callbacksubtypes: "callHost" }[name];
		const parameter = {
			intervals: ["value", "interval"], borrow: ["value", "owner0"]
			, transfer: ["ticket", "arg0"]
			, callbacksubtypes: ["callback", "handler"]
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
			, callbacksubtypes: "fallback=0 replies=2 path=[1, value] recovered=1 closed=true"
		}[name]);
		const inspect = intervals ? checkIntervals : name === "callbacksubtypes" ? checkCallbacks : checkOwnership;
		const negative = await inspect({ run, text, api, route, path, parameter, name, reject, example });
		const report = {
			route, parameter, receiptSha256: result.receiptSha256
			, archives: pkg.artifacts
			, bindingIrSha256: receipt.profiles[0].bindingIrSha256
			, apiSha256: sha256(api), clientSha256: sha256(client)
			, ...!intervals ? { name } : {}
			, ...intervals || callbacks ? { guideExampleSha256: sha256(example) } : {}
			, rustc: run("rustc", ["--version"])
			, rejected: negative.map(row => row[1]), output
		};
		if(audit)
		{
			const prior = JSON.parse(await readFile(new URL("rust-" + name + "-evidence.json", import.meta.url), "utf8"));
			assert.deepEqual(report, prior.find(row => row.route === route));
		}
		return { issues, observed, report };
	}
	finally
	{
		await rm(cwd, { recursive: true, force: true });
	}
};

const routes = !audit && process.argv[4] ? [process.argv[4]] : ["ordinary", "reviewed"];
const targets = (audit ? examples : [process.argv[3] ?? "intervals"]).flatMap((name, index) =>
	routes.map(route => ["rust/" + route + "/" + name, () => exercise(resolve(process.argv[audit ? 3 + index : 2]), name, route)]));
const inventory = await collectChecks(targets);
if(inventory.issues.length)
{
	console.error(inventory.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(audit ? inventory.results : inventory.results.map(row => row.report), null, 2));
