/**
 * Check project-free receipt verification, authentication failures and installed CLI use.
 *
 * @file
 */

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import { canonicalJson } from "../src/capsule/node.mjs";
import { parseCliArguments, validateCliResult } from "../src/cli/contract.mjs";
import { runCli } from "../src/cli/run.mjs";
import { createVerificationHandler, verificationHandler } from "../src/cli/verify.mjs";
import { inspectHandler } from "../src/cli/inspect.mjs";
import { createDeterministicTarGzFromFiles } from "../src/release/deterministic-archive.mjs";
import { alpha } from "../poc/lean-link-spike/descriptors.mjs";
import { generateJavaScriptPackage } from "../src/backends/javascript/generate.mjs";
import { buildCliNpmPackage } from "../src/release/cli-npm-package.mjs";
import { createLocalHandoff } from "./helpers/component-receipt-fixture.mjs";
import { createSignedHandoff, sha256 } from "./helpers/release-receipt-fixture.mjs";
import { validateComponentPackageReceipt } from "../src/release/component-package-receipt.mjs";
import { assertJsonSchema } from "./helpers/json-schema.mjs";
import { createPackageSetHandoff } from "./helpers/package-set.mjs";
import { writeNpmPackageSet } from "../src/release/package-set-assembly.mjs";

const execute = promisify(execFile);
const entrypoint = resolve("scripts/lean-bridge.mjs");
const handlers = { verify: verificationHandler };
const invoke = (args, options = {}) => runCli({ argv: ["verify", ...args, "--json"], handlers, environment: {}, ...options });
const hostileEnvironment = {
	LEAN_BRIDGE_CONFIG: "/missing/lean-bridge.cli.json"
	, LEAN_BRIDGE_PROJECT: "/missing/project"
	, LEAN_BRIDGE_TARGETS: "invalid target", LEAN_BRIDGE_CACHE: "invalid-cache"
	, LEAN_BRIDGE_CACHE_DIRECTORY: "/missing/cache"
	, LEAN_BRIDGE_BUILD_BACKEND: "missing-engine"
	, LEAN_BRIDGE_RUNTIME_ROOT: "/missing/runtime"
	, LEAN_BRIDGE_NPM_REGISTRY_MODE: "sandbox"
	, LEAN_BRIDGE_NPM_REGISTRY_URL: "not-a-registry-url"
};

test("versioned local receipts preserve component identity while naming an independent npm package", async t => {
	const local = await createLocalHandoff(t);
	const renamed = { ...local.receipt, schemaVersion: 2, package: { ...local.receipt.package, package: "@example/_library@2.3.4-beta.1" } };
	assert.equal(validateComponentPackageReceipt(renamed), true);
	await assertJsonSchema("component-package-receipt-v2", renamed);
	assert.throws(() => validateComponentPackageReceipt({ ...renamed, schemaVersion: 1 }), /does not name the component/);
	for(const coordinate of ["library", "1.2.3", "@example/lib@latest", "@example/lib@1.2.3+build.1", "@lean-bridge/runtime@1.0.0"])
		assert.throws(() => validateComponentPackageReceipt({ ...renamed, package: { ...renamed.package, package: coordinate } }), TypeError);
	assert.throws(() => validateComponentPackageReceipt({ ...renamed, runtime: { ...renamed.runtime, package: "impostor@1.0.0" } }), /runtime must name/);
	for(const archive of ["../outside.tgz", "..\\outside.tgz", "/outside.tgz", "archive.tgz\n", "archive\0.tgz"])
		assert.throws(() => validateComponentPackageReceipt({ ...renamed, package: { ...renamed.package, archive } }), /archive path/);
	await writeFile(local.receiptPath, canonicalJson(renamed));
	const result = await invoke(["--receipt", local.receiptPath]);
	assert.equal(result.exitCode, 0);
	assert.equal(result.response.result.component, "sample@1.0.0");
	assert.equal(result.response.result.package, "@example/_library@2.3.4-beta.1");
	const portable = JSON.parse((await execute(process.execPath, [local.verifierPath, "--receipt", local.receiptPath])).stdout);
	assert.equal(portable.package, result.response.result.package);
});

test("verify parsing ignores project configuration and limits environment overrides to presentation", async t => {
	const local = await createLocalHandoff(t);
	await writeFile(join(local.directory, "lean-bridge.cli.json"), "not valid JSON");
	for(const environment of [{}, hostileEnvironment])
	{
		const request = parseCliArguments(["verify", "--receipt", basename(local.receiptPath)], {
			cwd: local.directory, environment, stderrIsTTY: false
		});
		assert.equal(request.project, null);
		assert.equal(request.configuration.path, null);
		assert.deepEqual(request.cache, { policy: "off", directory: null });
		assert.deepEqual(request.verification, { verificationType: "local-npm", receiptPath: local.receiptPath, artifactRoot: null });
		assert.equal(request.format, "human");
		assert.equal(request.progress, "none");
	}
	const presentation = parseCliArguments(["verify", "--receipt", "r", "--artifacts", "a"], {
		cwd: local.directory
		, environment: { LEAN_BRIDGE_FORMAT: "json", LEAN_BRIDGE_PROGRESS: "plain" }
	});
	assert.equal(presentation.format, "json");
	assert.equal(presentation.progress, "plain");
	assert.equal(presentation.verification.artifactRoot, join(local.directory, "a"));
	assert.equal(parseCliArguments(["verify", "--help"], { environment: hostileEnvironment }).kind, "help");
	for(const args of [["verify", "--help"], ["--help"]])
	{
		const result = await execute(process.execPath, [entrypoint, ...args], {
			cwd: local.directory, env: { ...process.env, ...hostileEnvironment }
		});
		assert.match(result.stdout, /Signed verification requires all five options/);
		assert.equal(result.stderr, "");
	}
});

test("verify rejects missing, duplicate, mixed and author-only options as usage errors", async t => {
	const signed = await createSignedHandoff(t);
	const cases = [
		[], ["--receipt"], ["--receipt", ""]
		, ["--receipt", "r", "--receipt", "r"]
		, ["--receipt", "r", "--artifacts", ""]
		, ["--receipt", "r", "--format", "yaml"]
		, ["--receipt", "r", "--progress", "verbose"]
		, ["--receipt", "r", "--format", "human"]
		, ...["--project", "--config", "--target", "--cache", "--output", "--bundle", "--manifest", "--unknown"]
			.map(flag => ["--receipt", "r", flag, "value"])
		, ...["--interactive", "--check", "--dry-run", "--no-cache"].map(flag => ["--receipt", "r", flag])
		, [...signed.args, "--artifacts", "."]
	];
	for(const flag of ["--archive", "--policy", "--policy-sha256", "--subject", "--coordinate"])
	{
		const args = [...signed.args];
		args.splice(args.indexOf(flag), 2);
		cases.push(args);
	}
	const badHash = [...signed.args];
	badHash[badHash.indexOf("--policy-sha256") + 1] = "not-a-hash";
	cases.push(badHash);
	for(const args of cases)
	{
		const result = await invoke(args);
		assert.equal(result.exitCode, 64, JSON.stringify(args));
		assert.equal(result.response.result, null);
		assert.equal(result.response.command, null);
	}
});

test("local CLI results match the portable verifier and distinguish unsigned consistency", async t => {
	const local = await createLocalHandoff(t);
	const copied = JSON.parse((await execute(process.execPath, [local.verifierPath, "--receipt", local.receiptPath])).stdout);
	const result = await invoke(["--receipt", basename(local.receiptPath)], { cwd: local.directory });
	assert.equal(result.exitCode, 0);
	assert.deepEqual(result.response.result, { ...copied, verificationType: "local-npm", authenticated: false });
	assert.equal(result.response.project, null);
	assert.equal(validateCliResult(result.response), true);
	assert.throws(() => validateCliResult({ ...result.response, project: local.directory }), /no Lean project/);
	assert.throws(() => validateCliResult({ ...result.response, command: "build" }), /project must be a path/);
	const relocated = join(local.directory, "metadata");
	await mkdir(relocated);
	await copyFile(local.receiptPath, join(relocated, "receipt.json"));
	const overridden = await invoke(["--receipt", "metadata/receipt.json", "--artifacts", "."], { cwd: local.directory });
	assert.deepEqual(overridden.response.result, result.response.result);
	const human = await runCli({ argv: ["verify", "--receipt", local.receiptPath], handlers, environment: {} });
	assert.match(human.stdout, /archive consistency \(unsigned receipt\)/);
	assert.match(human.stdout, /component: sample@1.0.0/);
	assert.doesNotMatch(human.stdout, /project:|targets:|cache:/);
	const progress = await execute(process.execPath, [entrypoint, "verify", "--receipt", local.receiptPath, "--json", "--progress", "json"]);
	assert.equal(JSON.parse(progress.stdout).result.authenticated, false);
	assert.deepEqual(progress.stderr.trim().split("\n").map(line => JSON.parse(line).state), ["started", "completed"]);
});

test("signed CLI results match the portable verifier with both signatures authenticated", async t => {
	const signed = await createSignedHandoff(t);
	const portable = JSON.parse((await execute(process.execPath, [join(signed.directory, "verify-release-archive.mjs"), ...signed.args])).stdout);
	const result = await invoke(signed.args);
	assert.equal(result.exitCode, 0);
	assert.deepEqual(result.response.result, { ...portable, verificationType: "signed-archive", authenticated: true });
	assert.equal(result.response.result.publicationSignatures, 1);
	assert.equal(result.response.result.receiptSignatures, 1);
	const human = await runCli({ argv: ["verify", ...signed.args], handlers, environment: {} });
	assert.match(human.stdout, /signed archive authenticated against the trusted signer policy/);
	assert.match(human.stdout, /coordinate: @lean-bridge\/alpha@1.2.3/);
	assert.doesNotMatch(human.stdout, /project:|targets:|cache:/);
	const unsignedAttempt = await invoke(["--receipt", signed.receiptPath]);
	assert.equal(unsignedAttempt.exitCode, 1);
	assert.equal(unsignedAttempt.response.result, null);
	const local = await createLocalHandoff(t);
	const mismatched = [...signed.args];
	mismatched[mismatched.indexOf("--receipt") + 1] = local.receiptPath;
	assert.equal((await invoke(mismatched)).exitCode, 1);
});

test("local verification rejects corrupt inputs without changing or executing the handoff", async t => {
	for(const [name, change] of [
		["runtime bytes", value => writeFile(value.runtimePath, "changed")]
		, ["component bytes", value => writeFile(value.archivePath, "changed")]
		, ["missing archive", value => rm(value.archivePath)]
		, ["missing receipt", value => rm(value.receiptPath)]
		, ["invalid JSON", value => writeFile(value.receiptPath, "not JSON")]
		, ["noncanonical JSON", value => writeFile(value.receiptPath, JSON.stringify(value.receipt))]
		, ["unsupported receipt", value => writeFile(value.receiptPath, canonicalJson({ ...value.receipt, kind: "other-receipt" }))]
		, ["archive traversal", value => writeFile(value.receiptPath, canonicalJson({ ...value.receipt, runtime: { ...value.receipt.runtime, archive: "../outside.tgz" } }))]
	]) await t.test(name, async child => {
		const local = await createLocalHandoff(child);
		await change(local);
		const result = await invoke(["--receipt", local.receiptPath]);
		assert.equal(result.exitCode, 1);
		assert.equal(result.response.result, null);
		assert.equal(result.response.diagnostics[0].path, local.receiptPath);
	});
});

test("signed verification fails closed for every integrity and authentication boundary", async t => {
	const rewriteReceipt = async (value, change) => {
		const receipt = JSON.parse(await readFile(value.receiptPath, "utf8"));
		change(receipt);
		const bytes = canonicalJson(receipt);
		await writeFile(value.receiptPath, bytes);
		await writeFile(join(value.directory, "release-receipt.sha256"), `${sha256(bytes)}  release-receipt.json\n`);
	};
	const replaceArgument = (value, flag, replacement) => { value.args[value.args.indexOf(flag) + 1] = replacement; };
	for(const [name, change] of [
		["archive bytes", value => writeFile(value.archivePath, "changed")]
		, ["missing archive", value => rm(value.archivePath)]
		, ["missing sidecar", value => rm(join(value.directory, "release-receipt.sha256"))]
		, ["sidecar hash", value => writeFile(join(value.directory, "release-receipt.sha256"), "changed")]
		, ["malformed receipt", value => writeFile(value.receiptPath, "not JSON")]
		, ["noncanonical receipt", async value => writeFile(value.receiptPath, JSON.stringify(JSON.parse(await readFile(value.receiptPath, "utf8"))))]
		, ["receipt type", value => rewriteReceipt(value, receipt => { receipt.predicateType = "unknown"; })]
		, ["receipt signature", value => rewriteReceipt(value, receipt => { receipt.envelope.signatures[0].sig = Buffer.alloc(64).toString("base64"); })]
		, ["publication signature", value => rewriteReceipt(value, receipt => { receipt.publicationAuthorization.envelope.signatures[0].sig = Buffer.alloc(64).toString("base64"); })]
		, ["trusted policy", value => replaceArgument(value, "--policy-sha256", "0".repeat(64))]
		, ["substituted policy", async value => {
			const policy = JSON.parse(await readFile(value.policyPath, "utf8"));
			policy.signers[0].identity = "https://example.invalid/substitute";
			await writeFile(value.policyPath, canonicalJson(policy));
		}]
		, ["subject", value => replaceArgument(value, "--subject", "another/package.tgz")]
		, ["coordinate", value => replaceArgument(value, "--coordinate", "another@1.2.3")]
		, ["filename", async value => {
			const renamed = join(value.directory, "renamed.tgz");
			await copyFile(value.archivePath, renamed);
			replaceArgument(value, "--archive", renamed);
		}]
	]) await t.test(name, async child => {
		const signed = await createSignedHandoff(child);
		await change(signed);
		const result = await invoke(signed.args);
		assert.equal(result.exitCode, 1);
		assert.equal(result.response.result, null);
		assert.equal(result.response.diagnostics.length, 1);
	});
});

test("verification cancellation wins before and after a validator completes", async () => {
	for(const before of [true, false])
	{
		const cancellation = new AbortController();
		let calls = 0;
		const verify = createVerificationHandler({ verifyLocal: async () => {
			calls++;
			cancellation.abort();
			return { verified: true };
		} });
		if(before) cancellation.abort();
		const result = await invoke(["--receipt", "unused.json"], { signal: cancellation.signal, handlers: { verify } });
		assert.equal(result.exitCode, 130);
		assert.equal(result.response.status, "cancelled");
		assert.equal(result.response.result, null);
		assert.equal(calls, before ? 0 : 1);
	}
});

// Generated declarations with an entry point that would fail on import.
const inspectionFixture = async t => {
	const local = await createLocalHandoff(t);
	const ir = structuredClone(alpha.bindingIr);
	ir.component = local.receipt.component;
	const fn = ir.declarations.find(item => item.name === "roundTrip");
	fn.source.extensions["lean-lang.org/theorem-references"] = ["Alpha.mentioned"];
	const files = generateJavaScriptPackage(ir);
	const identity = canonicalJson({ schemaVersion: 1, files: [] });
	const runtimeIdentity = sha256(identity);
	const runtime = { name: "@lean-bridge/runtime", version: "1.0.0", leanBridge: { runtimeIdentity } };
	const info = { ...ir.component, dependencies: { [runtime.name]: runtime.version } };
	const directory = join(local.directory, "consumer", "node_modules");
	const write = async (key, name, entries) => {
		const root = join(directory, name);
		for(const [path, data] of Object.entries(entries))
		{
			await mkdir(join(root, path, ".."), { recursive: true });
			await writeFile(join(root, path), data);
		}
		const archive = createDeterministicTarGzFromFiles({
			sourceDateEpoch: 1
			, files: Object.entries(entries).map(([path, data]) => ({ path: "package/" + path, bytes: Buffer.from(data), mode: 0o644 }))
		});
		local.receipt[key].sha256 = sha256(archive);
		await writeFile(join(local.directory, local.receipt[key].archive), archive);
	};
	await write("runtime", runtime.name, { "package.json": canonicalJson(runtime), "runtime-identity.json": identity });
	await write("package", info.name, { ...files
		, "index.mjs": "throw new Error('do not run this package');"
		, "metadata/binding-ir.json": canonicalJson(ir)
		, "package.json": canonicalJson(info) });
	local.receipt.bindingIrSha256 = JSON.parse(files["binding-manifest.json"]).bindingIrSha256;
	await writeFile(local.receiptPath, canonicalJson(local.receipt));
	return { ...local, installed: join(directory, info.name), ir, runtimeIdentity };
};

test("inspection checks the compiled profile even when archives and receipt sidecar match", async t => {
	for(const field of ["matching", "bindingIrSha256", "runtimeIdentity"])
	{
		await t.test(field, async child => {
			const { directory, receipt, runtimeIdentity, installed } = await inspectionFixture(child);
			if(field === "bindingIrSha256") receipt.bindingIrSha256 = sha256("different bindings");
			await writeNpmPackageSet({
				root: directory, report: receipt
				, runtimeIdentity: field === "runtimeIdentity" ? sha256("another runtime") : runtimeIdentity
			});
			const receiptPath = join(directory, "package-set-receipt.json");
			const inspection = { packagePath: installed, receiptPath, symbol: "roundTrip" };
			const response = await inspectHandler({ inspection });
			if(field === "matching")
			{
				assert.equal(response.status, "ok");
				assert.equal(response.result.integrity.bindingIrSha256, receipt.bindingIrSha256);
				assert.equal(response.result.integrity.authenticated, false);
				return;
			}
			assert.equal(response.status, "failed");
			assert.equal(response.result, null);
			assert.match(response.diagnostics[0].message, field === "bindingIrSha256"
				? /Binding metadata differs/u : /Runtime identity differs/u);
		});
	}
});

test("inspect works offline after relocation and rejects missing or inconsistent evidence", async t => {
	const fixture = await inspectionFixture(t);
	const { installed, receiptPath, receipt, archivePath, ir } = fixture;
	const invokeInspect = async (path, args = [], symbol = "roundTrip") => {
		const result = await runCli({
			argv: ["inspect", "--package", path, "--symbol", symbol, "--json", ...args]
			, environment: hostileEnvironment, handlers: { inspect: inspectHandler }
		});
		await assertJsonSchema("cli-result", result.response);
		return result.response;
	};
	const recorded = await invokeInspect(installed);
	assert.equal(recorded.result.integrity.receiptSha256, null);
	assert.deepEqual(recorded.result.related, ["Alpha.mentioned"]);
	assert.deepEqual(recorded.result.claims, []);
	const relocated = join(fixture.directory, "moved release");
	await mkdir(relocated);
	for(const path of [receiptPath, archivePath, fixture.runtimePath]) await copyFile(path, join(relocated, basename(path)));
	const args = ["--receipt", receiptPath];
	const checked = await invokeInspect(installed, args);
	assert.equal(checked.status, "ok");
	assert.equal(checked.result.integrity.authenticated, false);
	assert.equal(checked.result.integrity.receiptSha256, sha256(await readFile(receiptPath)));
	assert.deepEqual((await invokeInspect(relocated)).result, checked.result);
	for(const symbol of ["unknown", "../index.mjs"]) assert.equal((await invokeInspect(installed, [], symbol)).status, "failed");
	const fails = async (path, data, options = args) => {
		const original = await readFile(path);
		await writeFile(path, data);
		try
		{ assert.equal((await invokeInspect(installed, options)).status, "failed", path); }
		finally
		{ await writeFile(path, original); }
	};
	await fails(receiptPath, "{");
	await fails(receiptPath, canonicalJson({ ...receipt, package: { ...receipt.package, archive: "../sample.tgz" } }));
	await fails(archivePath, "substituted archive");
	await fails(join(installed, "index.mjs"), "substituted module");
	await fails(fixture.runtimePath, "substituted runtime");
	const metadata = join(installed, "metadata/binding-ir.json");
	await fails(metadata, canonicalJson({ ...ir, schemaVersion: 999 }), []);
	ir.declarations[0].documentation.summary = "Stale metadata.";
	await fails(metadata, canonicalJson(ir), []);
	await rm(metadata);
	assert.equal((await invokeInspect(installed)).status, "failed");
	await symlink(receiptPath, metadata);
	assert.equal((await invokeInspect(installed)).status, "failed");
});

test("an offline-installed runtime-free CLI verifies npm, package-set and signed handoffs with only Node on PATH", async t => {
	const inspection = await inspectionFixture(t);
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-verify-installed-"));
	t.after(() => rm(scratch, { recursive: true, force: true }));
	const built = await buildCliNpmPackage({ outputRoot: join(scratch, "candidate") });
	assert.equal(built.report.runtimeIncluded, false);
	// Exercise the documented bootstrap with a pin obtained before the download.
	const guide = await readFile("docs/consume/receive-package.md", "utf8");
	const installer = guide.split("### Install the verifier CLI\n")[1].split("```sh\n")[1].split("\n```")[0]
		.split("\n").slice(1).join("\n");
	const pin = sha256(await readFile(built.archive));
	const toolDirectory = async root => {
		const names = (await readdir(root)).filter(name => name.startsWith("lean-bridge-tools."));
		assert.equal(names.length, 1);
		return join(root, names[0]);
	};
	const install = async (archive, tools) => {
		await mkdir(tools);
		await execute("/bin/sh", ["-c", installer], {
			cwd: scratch
			, env: { ...process.env, TMPDIR: tools, LEAN_BRIDGE_CLI_ARCHIVE: archive, LEAN_BRIDGE_CLI_SHA256: pin }
		});
	};
	const replaced = join(scratch, "substituted.tgz");
	await writeFile(replaced, "different CLI bytes");
	const rejected = join(scratch, "rejected tools");
	await assert.rejects(install(replaced, rejected), error => error.stdout.includes("cli.tgz: FAILED"));
	assert.deepEqual(await readdir(await toolDirectory(rejected)), ["cli.tgz"]);
	const tools = join(scratch, "verification tools");
	await install(built.archive, tools);
	const consumer = await toolDirectory(tools);
	const executable = join(consumer, "node_modules/.bin/lean-bridge");
	const working = join(scratch, "unrelated");
	const bin = join(scratch, "bin");
	await mkdir(working);
	await mkdir(bin);
	await symlink(process.execPath, join(bin, "node"));
	await writeFile(join(working, "lean-bridge.cli.json"), "not valid JSON");
	const local = await createLocalHandoff(t);
	const renamed = await createLocalHandoff(t);
	renamed.receipt.schemaVersion = 2;
	renamed.receipt.package.package = "@example/_library@2.3.4-beta.1";
	await writeFile(renamed.receiptPath, canonicalJson(renamed.receipt));
	const signed = await createSignedHandoff(t);
	for(const script of [local.verifierPath, renamed.verifierPath, join(signed.directory, "verify-release-archive.mjs")])
		await writeFile(script, 'throw new Error("Do not execute code from the handoff");\n');
	const packageSet = await createPackageSetHandoff(t);
	const inputPaths = [
		local.receiptPath, local.runtimePath, local.archivePath, local.verifierPath
		, renamed.receiptPath, renamed.runtimePath, renamed.archivePath
		, renamed.verifierPath
		, signed.receiptPath, signed.archivePath, signed.policyPath
		, join(signed.directory, "release-receipt.sha256")
		, packageSet.receiptPath, `${packageSet.receiptPath}.sha256`
		, ...packageSet.receipt.packages.flatMap(pkg => pkg.artifacts.map(artifact => join(packageSet.root, artifact.path)))
	];
	const before = await Promise.all(inputPaths.map(path => readFile(path)));
	// Run the actual instructions from this locally generated fixture, with only
	// the independently installed CLI and Node available. The adjacent script throws.
	const verification = JSON.parse(await readFile(signed.receiptPath, "utf8")).statement.predicate.verification;
	const documented = guide.split("### Authenticate a signed archive\n")[1].split("```sh\n")[1].split("\n```")[0];
	assert.equal(documented.replaceAll("\\\n  ", ""), verification.command);
	const handoff = signed.archiveHandoffs.find(item => item.archive === signed.archivePath);
	const trustedHash = signed.args[signed.args.indexOf("--policy-sha256") + 1];
	const env = { PATH: join(consumer, "node_modules/.bin") + ":" + bin, LEAN_BRIDGE_POLICY_SHA256: trustedHash };
	assert.ok(!verification.requiredInputs.includes("verify-release-archive.mjs"));
	for(const [command, variables] of [
		[verification.command, {
			LEAN_BRIDGE_ARCHIVE: signed.archivePath
			, LEAN_BRIDGE_SUBJECT: handoff.subject
			, LEAN_BRIDGE_COORDINATE: handoff.coordinate
		}]
		, [handoff.command, {}]
	]){
		assert.match(command, /^lean-bridge verify /u);
		assert.ok(!command.includes(trustedHash));
		const verify = environment => execute("/bin/sh", ["-c", command + " --json"], {
			cwd: signed.directory, env: { ...env, ...variables, ...environment }
		});
		const { stdout } = await verify({});
		assert.equal(JSON.parse(stdout).result.authenticated, true);
		await assert.rejects(verify({ LEAN_BRIDGE_POLICY_SHA256: "" }), /Set LEAN_BRIDGE_POLICY_SHA256/u);
		await assert.rejects(verify({ LEAN_BRIDGE_POLICY_SHA256: "0".repeat(64) }), error => error.code === 1);
	}
	const verificationCases = [
		[["--receipt", local.receiptPath], false]
		, [["--receipt", renamed.receiptPath], false], [signed.args, true]
		, [["--receipt", packageSet.receiptPath], false]
	];
	await chmod(working, 0o555);
	try
	{
		for(const extra of [{}, { LEAN_BRIDGE_CONFIG: undefined }])
		{
			const options = { cwd: working, env: { ...hostileEnvironment, ...extra, PATH: bin, LANG: "C.UTF-8" } };
			const inspectionArgs = ["inspect", "--package", inspection.installed, "--symbol", "roundTrip", "--receipt", inspection.receiptPath];
			const output = await execute(executable, inspectionArgs, options);
			assert.match(output.stdout, /Alpha\.roundTrip/u);
			assert.match(output.stdout, /not been authenticated/u);
			for(const [args, authenticated] of verificationCases)
			{
				const result = JSON.parse((await execute(executable, ["verify", ...args, "--json"], options)).stdout);
				assert.equal(result.status, "ok");
				assert.equal(result.result.authenticated, authenticated);
			}
		}
		assert.deepEqual(await Promise.all(inputPaths.map(path => readFile(path))), before);
		assert.deepEqual(await readdir(working), ["lean-bridge.cli.json"]);
	}
	finally
	{ await chmod(working, 0o755); }
});
