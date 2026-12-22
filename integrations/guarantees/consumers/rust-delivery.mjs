/** @file Inspect the installed Rustdoc and run the guide against Cargo task and synchronous packages. */
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { hashBindingIr } from "../../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { installVerifiedRustCrate } from "../../../tests/helpers/rust-task-install.mjs";
import { runNativeTool } from "../../../tests/helpers/native-effect-consumers.mjs";

const [tasks, cursors] = process.argv.slice(2).map(p => resolve(p));
const text = path => readFile(path, "utf8");
const json = async path => JSON.parse(await text(path));
const guide = await text("docs/consume/rust.md");
const example = after => guide.split(after)[1].split("```rust\n")[1].split("```")[0];
const owners = await json(join(tasks, "dual/owners.json"));
const parked = await json(join(tasks, "parked/parked.json"));
assert.deepEqual(parked.releases, owners.reports);
const summaries = [];
const routes = ["ordinary", "reviewed"];
for(const route of routes) for(const task of [true, false])
{
	const handoff = task ? join(tasks, route, "handoff") : join(cursors, route, "dials/release");
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(handoff, "package-set-receipt.json") });
	const profile = receipt.profiles[0];
	assert.equal(profile.id, task ? "native-rust-task-v1" : "native-rust-io-v1");
	if(task) assert.equal(result.receiptSha256, owners.reports.find(p => p.route === route).receiptSha256);
	const root = await mkdtemp(join(tmpdir(), "rust-delivery-"));
	try
	{
		const env = { PATH: process.env.PATH
			, CARGO_HOME: process.env.CARGO_HOME
			, CARGO_NET_OFFLINE: "true", CARGO_BUILD_JOBS: "1"
			, CARGO_INCREMENTAL: "0", CARGO_PROFILE_DEV_DEBUG: "0"
			, RUSTDOCFLAGS: "-Dwarnings", LEAN_NUM_THREADS: "1" };
		const cargo = (...args) => runNativeTool("cargo", args, root, env);
		const install = p => {
			assert.equal(p.artifacts.length, 1);
			const archive = p.artifacts[0];
			return installVerifiedRustCrate(root, p.name, p.version, join(handoff, archive.path), archive.sha256, env);
		};
		const component = receipt.packages.find(p => p.role === "component");
		const source = await install(component);
		const provider = receipt.packages.find(p => p.role === "runtime");
		assert.deepEqual(provider.artifacts, [owners.reports[0].runtimeArchive]);
		const runtime = await install(provider);
		const api = await json(join(source, "lean-bridge/binding-ir.json"));
		assert.equal(hashBindingIr(api), profile.bindingIrSha256);
		const evidence = await json(join(source, "lean-bridge/elaboration.json"));
		assert.equal(Boolean(evidence.reviewedSourceSha256), route === "reviewed");
		const lib = await text(join(source, "src/lib.rs"));
		const alias = task ? "task_lab" : "dials";
		await mkdir(join(root, "src"));
		await writeFile(join(root, "Cargo.toml"), `[package]
name = "guide"
version = "1.0.0"
edition = "2021"
[dependencies]
${alias} = { package = ${JSON.stringify(component.name)}, path = ${JSON.stringify(source)} }
[patch.crates-io]
lean-bridge-task-runtime = { path = ${JSON.stringify(runtime)} }
`);
		const snippet = example(task ? "This example uses the task lab's API:" : "### Iterate without an executor");
		const main = task ? "use task_lab as lab;\nmod pulse_checks;\nfn main() { pulse_checks::block(example()).unwrap(); }"
			: "fn main() { assert_eq!(first_two().unwrap(), vec![0, 1]); }";
		if(task) await copyFile(join(tasks, "client/pulse_checks.rs"), join(root, "src/pulse_checks.rs"));
		await writeFile(join(root, "src/main.rs"), snippet + main + "\n");
		await cargo("generate-lockfile", "--offline");
		const resolved = await text(join(root, "Cargo.lock"));
		await cargo("doc", "--locked", "--offline", "--no-deps", "-p", component.name);
		const page = name => text(join(root, "target/doc", component.name.replaceAll("-", "_"), "fn." + name + ".html"));
		for(const fn of api.declarations)
		{
			const html = await page(fn.name);
			assert.ok(html.includes("Lean: " + fn.source.declaration + "."), fn.name);
			for(const p of fn.parameters)
				assert.ok(html.includes(p.name + ":"), fn.name + " missing " + p.name);
		}
		const hints = task ? {
			checked: "An inner Err is data", local_start: "Fault::TaskIo"
			, series: "next().await", cb_repeat_call: "Callbacks run on the main thread"
			, alias: "You keep the handle"
		} : { sequence: "drop the cursor", checked: "A failed pull returns one error" };
		for(const [fn, hint] of Object.entries(hints)) assert.ok((await page(fn)).includes(hint), hint);
		await cargo("run", "--locked", "--offline");
		if(!task)
		{
			const description = "Count from zero up to, but not including, the limit.";
			assert.equal((await page("sequence")).includes(description), route === "reviewed");
			assert.doesNotMatch(resolved, /name = "(?:async-io|futures-core|polling)"/u);
			await copyFile("tests/fixtures/native-immediate-cursor/consumer.rs", join(root, "src/main.rs"));
			await writeFile(join(root, "state"), "open");
			await cargo("run", "--locked", "--offline");
			assert.equal(await text(join(root, "state")), "closed");
		}
		summaries.push({ route, profile: profile.id
			, functions: api.declarations.length
			, receiptSha256: result.receiptSha256
			, bindingIrSha256: profile.bindingIrSha256
			, consumerLockSha256: sha256(resolved)
			, apiSha256: sha256(lib), guideSha256: sha256(snippet) });
	}
	finally
	{
		await rm(root, { recursive: true, force: true });
	}
}
console.log(JSON.stringify({ summaries, owners, parked: { clientSha256: parked.clientSha256, orders: parked.orders } }, null, 2));
