/**
 * Closed package identities, safe archive hashing and Node-only CLI verification.
 *
 * @file
 */
import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { packageSetReceiptName, readReceiptBytes, validatePackageSetReceipt, verifyPackageSetReceipt, writePackageSetReceipt } from "../src/release/package-set-receipt.mjs";
import { builderIdentityName, readBuilderIdentityClaim, validateBuilderIdentity, writeBuilderIdentity } from "../src/release/package-set-receipt.mjs";
import { writeCombinedPackageSet } from "../src/release/package-set-assembly.mjs";
import { runCli } from "../src/cli/run.mjs";
import { verificationHandler } from "../src/cli/verify.mjs";
import { assertJsonSchema } from "./helpers/json-schema.mjs";
import {
	copyPackageSetHandoff, createPackageSetHandoff, retainPackageSetEvidence
} from "./helpers/package-set.mjs";

test("synchronous PHP-Wasm receipts compose the runtime, npm adapter and Composer API", async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const packages = receipt.packages.filter(p => p.target === "php-wasm");
	assert.equal(packages.length,3);
	const compiled = receipt.profiles.find(p => p.id === packages[0].profile);
	const profile = { ...compiled, id: "php-wasm-sync-io-v1" };
	const set = { ...receipt, profiles: [profile], packages: packages.map(p => ({...p,profile: profile.id})) };
	await assertJsonSchema("package-set-receipt",set); assert.equal(validatePackageSetReceipt(set),true);
	set.packages[0].target = "php-native";
	assert.throws(()=>validatePackageSetReceipt(set),/target, ecosystem and profile disagree/u);
});

test("Python host components require their pinned runtime; existing native wheels remain embedded", async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const previous = receipt.packages.find(p => p.target === "pypi"), id = "native-python-host-v1";
	const profile = { ...receipt.profiles.find(p => p.id === previous.profile), id };
	const runtime = {
		...structuredClone(previous), name: "lean-bridge-host-runtime"
		, version: `1+${profile.runtimeIdentity}.${"c".repeat(64)}`, profile: id
		, role: "runtime", runtimeDelivery: "provided"
		, artifacts: [{ ...previous.artifacts[0], path: "runtime.whl" }]
	};
	const app = { ...structuredClone(previous), profile: id, runtimeDelivery: "dependency", requires: [{ ecosystem: "pypi", name: runtime.name, version: runtime.version }] };
	const host = { ...receipt, profiles: [profile], packages: [app, runtime] };
	await assertJsonSchema("package-set-receipt", host);
	assert.equal(validatePackageSetReceipt(host), true);
	const tasks = structuredClone(host);
	tasks.profiles[0].id = "native-python-task-v1";
	for(const pkg of tasks.packages) pkg.profile = tasks.profiles[0].id;
	await assertJsonSchema("package-set-receipt", tasks);
	assert.equal(validatePackageSetReceipt(tasks), true);
	const missingRuntime = structuredClone(tasks);
	missingRuntime.packages.pop();
	assert.throws(() => validatePackageSetReceipt(missingRuntime));
	const combined = { ...receipt, profiles: [...receipt.profiles, profile], packages: [...receipt.packages.filter(p => p.target !== "pypi"), app, runtime] };
	await assertJsonSchema("package-set-receipt", combined);
	assert.equal(validatePackageSetReceipt(combined), true);
	for(const edit of [
		r => { r.packages[0].runtimeDelivery = "embedded"; }
		, r => { r.packages[0].requires = []; }
		, r => { r.packages[1].version = r.packages[0].requires[0].version = "0+wrong"; }
		, r => { r.packages[1].name = r.packages[0].requires[0].name = "different-runtime"; }
		, r => { r.profiles[0].id = r.packages[0].profile = r.packages[1].profile = "native-library-v1"; }
	]) {
		const changed = structuredClone(host); edit(changed);
		assert.throws(() => validatePackageSetReceipt(changed));
	}
	assert.equal(validatePackageSetReceipt(receipt), true);
});

test("C task receipts require a C archive with an embedded runtime, not a Python dependency", async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const c = structuredClone(receipt.packages.find(p => p.target === "c"));
	const profile = { ...receipt.profiles.find(p => p.id === c.profile), id: "native-c-task-v1" };
	c.profile = profile.id;
	const tasks = { ...receipt, profiles: [profile], packages: [c] };
	await assertJsonSchema("package-set-receipt", tasks); assert.equal(validatePackageSetReceipt(tasks), true);
	for(const patch of [{ ecosystem: "cpp", target: "cpp" }, { role: "runtime", runtimeDelivery: "provided" }, { runtimeDelivery: "dependency" }])
		assert.throws(() => validatePackageSetReceipt({ ...tasks, packages: [{ ...c, ...patch }] }));
});

for(const delivery of ["task", "io"]) test(`C++ ${delivery} receipts require a C++ component archive with an embedded runtime`, async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const cpp = structuredClone(receipt.packages.find(p => p.target === "cpp"));
	const profile = { ...receipt.profiles.find(p => p.id === cpp.profile), id: `native-cpp-${delivery}-v1` };
	cpp.profile = profile.id;
	const tasks = { ...receipt, profiles: [profile], packages: [cpp] };
	await assertJsonSchema("package-set-receipt", tasks);
	assert.equal(validatePackageSetReceipt(tasks), true);
	for(const patch of [
		{ ecosystem: "c", target: "c" }
		, { role: "runtime", runtimeDelivery: "provided" }
		, { runtimeDelivery: "dependency" }
	]) assert.throws(() => validatePackageSetReceipt({ ...tasks, packages: [{ ...cpp, ...patch }] }));
});

const rustProfiles = { tasks: "native-rust-task-v1", "synchronous IO packages": "native-rust-io-v1", "host-object packages": "native-rust-host-v1" };
for(const [title, id] of Object.entries(rustProfiles)) test(`Rust ${title} require exactly the compatible Cargo runtime provider; ordinary Rust stays embedded`, async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const previous = receipt.packages.find(p => p.target === "cargo");
	const profile = { ...receipt.profiles.find(p => p.id === previous.profile), id };
	const runtime = { ...structuredClone(previous)
		, name: "lean-bridge-task-runtime", version: "1.0.0-r" + "a".repeat(64)
		, role: "runtime", profile: id, runtimeDelivery: "provided"
		, artifacts: [{ ...previous.artifacts[0], path: "runtime.crate" }] };
	const need = { ecosystem: "cargo", name: runtime.name, version: runtime.version };
	const app = { ...structuredClone(previous), profile: id, runtimeDelivery: "dependency", requires: [need] };
	const set = { ...receipt, profiles: [profile], packages: [app, runtime] };
	await assertJsonSchema("package-set-receipt", set);
	assert.equal(validatePackageSetReceipt(set), true);
	for(const mutate of [
		r => r.packages.pop(), r => { r.packages[0].requires = []; }
		, r => { r.packages[0].runtimeDelivery = "embedded"; }
		, r => { r.packages[1].name = "other"; }
		, r => { r.packages[1].version = "1.0.0"; }
		, r => { r.packages[0].requires[0].version = "1.0.0"; }
		, r => { r.packages[1].runtimeIdentity = "e".repeat(64); }
	]) {
		const bad = structuredClone(set); mutate(bad); assert.throws(() => validatePackageSetReceipt(bad));
	}
	assert.equal(previous.runtimeDelivery, "embedded");
});

test("one closed receipt covers every ordinary package ecosystem and deterministically records its archives", async t => {
	const handoff = await createPackageSetHandoff(t);
	await assertJsonSchema("package-set-receipt", handoff.receipt);
	assert.equal(validatePackageSetReceipt(handoff.receipt), true);
	const displayName = structuredClone(handoff.receipt);
	displayName.component.name = "Willow Δ";
	assert.equal(validatePackageSetReceipt(displayName), true, "Display names are independent of canonical component IDs");
	await assertJsonSchema("package-set-receipt", displayName);
	const result = await verifyPackageSetReceipt({ receiptPath: handoff.receiptPath });
	assert.equal(result.verified, true); assert.equal(result.archives, 17); assert.equal(result.packages.length, 16);
	const moved = join(handoff.root, "relocated");
	await copyPackageSetHandoff(handoff.root, moved);
	await rm(join(moved, packageSetReceiptName)); await rm(join(moved, `${packageSetReceiptName}.sha256`));
	const rebuilt = await writePackageSetReceipt({ root: moved, ...handoff.receipt, profiles: [...handoff.receipt.profiles].reverse(), packages: [...handoff.receipt.packages].reverse() });
	assert.deepEqual(rebuilt, handoff.receipt);
	assert.deepEqual(await readFile(join(moved, packageSetReceiptName)), await readFile(handoff.receiptPath));
});

test("retained package evidence is canonical, verified and closed over original archives", async t => {
	const handoff = await createPackageSetHandoff(t);
	await assert.rejects(retainPackageSetEvidence(handoff.root
		, join(handoff.root, "nested-evidence")), /must be disjoint/u);
	await assert.rejects(retainPackageSetEvidence(handoff.root
		, join(handoff.root, "..")), /must be disjoint/u);
	const retained = `${handoff.root}-retained-evidence`;
	t.after(() => rm(retained, { recursive: true, force: true }));
	await mkdir(retained, { recursive: true });
	await writeFile(join(retained, "stale.txt"), "must not survive\n");
	await assert.rejects(retainPackageSetEvidence(handoff.root, retained)
		, /must not already exist/u);
	await rm(retained, { recursive: true });
	const evidence = await retainPackageSetEvidence(handoff.root, retained);
	assert.deepEqual(evidence.receipt, handoff.receipt);
	assert.equal(evidence.receiptSha256
		, sha256(await readFile(handoff.receiptPath)));
	assert.equal(evidence.archives, 17);
	assert.equal(evidence.archiveBytes, handoff.receipt.packages
		.flatMap(pkg => pkg.artifacts)
		.reduce((total, artifact) => total + artifact.bytes, 0));
	assert.equal(evidence.files.length, evidence.archives + 2);
	assert.ok(evidence.files.includes(packageSetReceiptName));
	assert.ok(evidence.files.includes(`${packageSetReceiptName}.sha256`));
	assert.ok(!evidence.files.includes("stale.txt"));
	for(const pkg of handoff.receipt.packages) for(const artifact of pkg.artifacts)
		assert.deepEqual(await readFile(join(retained, artifact.path))
			, await readFile(join(handoff.root, artifact.path)));
});

test("owned npm receipts select their checked compiled profile without changing other targets", async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const owned = structuredClone(receipt);
	owned.profiles.find(item => item.id === "component-scalars-v1").id = "javascript-wasm-owned-v1";
	for(const pkg of owned.packages.filter(item => item.target === "npm")) pkg.profile = "javascript-wasm-owned-v1";
	assert.equal(validatePackageSetReceipt(owned), true);
	await assertJsonSchema("package-set-receipt", owned);
	for(const mutate of [
		value => { value.packages.find(item => item.target === "npm").profile = "component-scalars-v1"; }
		, value => { value.packages.find(item => item.target === "php-wasm").profile = "javascript-wasm-owned-v1"; }
		, value => { value.packages.find(item => item.target === "c").profile = "javascript-wasm-owned-v1"; }
	]) {
		const changed = structuredClone(owned); mutate(changed);
		assert.throws(() => validatePackageSetReceipt(changed));
	}
});

test("receipt validation rejects metadata drift, incompatible runtimes, dependency cycles and coordinate collisions", async t => {
	const { receipt } = await createPackageSetHandoff(t);
	const npm = value => value.packages.find(pkg => pkg.target === "npm" && pkg.role === "component");
	const php = value => value.packages.find(pkg => pkg.target === "php-wasm" && pkg.role === "component");
	for(const change of [
		value => { value.schemaVersion = 2; }
		, value => { value.extra = true; }
		, value => { value.component.id = "elsewhere@1.0.0"; }
		, value => { value.component.name = ""; }
		, value => { value.component.id = "Willow@2.0.0"; }
		, value => { value.source.treeSha256 += "\n"; }
		, value => { value.profiles.push(value.profiles[0]); }
		, value => { npm(value).runtimeIdentity = "0".repeat(64); }
		, value => { npm(value).requires[0].version = "2.0.0"; }
		, value => { php(value).name = npm(value).name; }
		, value => { php(value).name = npm(value).name; php(value).version = "9.0.0"; }
		, value => { npm(value).requires = [{ ecosystem: "npm", name: npm(value).name, version: npm(value).version }]; }
		, value => { npm(value).runtimeDelivery = "embedded"; }
		, value => { npm(value).target = "php-wasm"; }
		, value => { npm(value).requires = [null]; }
		, value => { npm(value).requires.push(npm(value).requires[0]); }
		, value => { npm(value).requires[0].extra = true; }
		, value => { npm(value).version = "latest"; }
		, value => { npm(value).artifacts[0].bytes = -1; }
		, value => { npm(value).artifacts[0].sha256 = "bad"; }
		, value => { npm(value).artifacts.push(npm(value).artifacts[0]); }
	]) {
		const changed = structuredClone(receipt); change(changed);
		assert.throws(() => validatePackageSetReceipt(changed));
	}
	for(const target of ["nuget", "pypi"])
	{
		const changed = structuredClone(receipt), original = changed.packages.find(pkg => pkg.target === target);
		const alias = { ...original, name: original.name.toUpperCase(), version: "7.0.0" };
		changed.packages.push(alias);
		assert.throws(() => validatePackageSetReceipt(changed), { code: "package-set-coordinate-conflict" });
	}
	for(const path of ["../escape", "/absolute", "nested/../../escape", "a\\b", "a\0b", "a\nb", "a//b", "a/./b", packageSetReceiptName, `${packageSetReceiptName}.sha256`])
	{
		const changed = structuredClone(receipt); npm(changed).artifacts[0].path = path;
		assert.throws(() => validatePackageSetReceipt(changed));
	}
});

test("verification rejects corrupt archives, missing sidecars, symlinks and non-regular inputs without changing files", async t => {
	for(const label of ["archive", "same-size-archive", "missing-archive", "sidecar", "receipt", "missing-sidecar", "symlink", "receipt-link", "sidecar-link", "directory-link", "directory", "oversize"])
	await t.test(label, async child => {
		const handoff = await createPackageSetHandoff(child);
		const artifact = join(handoff.root, handoff.receipt.packages[0].artifacts[0].path);
		if(label === "archive") await writeFile(artifact, "changed");
		if(label === "same-size-archive")
		{ const bytes = await readFile(artifact); bytes[0] ^= 1; await writeFile(artifact, bytes); }
		if(label === "missing-archive") await rm(artifact);
		if(label === "sidecar") await writeFile(`${handoff.receiptPath}.sha256`, "changed");
		if(label === "missing-sidecar") await rm(`${handoff.receiptPath}.sha256`);
		if(label === "receipt") await writeFile(handoff.receiptPath, JSON.stringify(handoff.receipt));
		if(label === "oversize") await writeFile(handoff.receiptPath, Buffer.alloc(4 * 1024 ** 2 + 1));
		if(label === "symlink")
		{ await rename(artifact, `${artifact}.outside`); await symlink(`${artifact}.outside`, artifact); }
		if(label === "receipt-link" || label === "sidecar-link")
		{
			const path = `${handoff.receiptPath}${label === "sidecar-link" ? ".sha256" : ""}`;
			await rename(path, `${path}.outside`); await symlink(`${path}.outside`, path);
		}
		if(label === "directory-link")
		{ await rename(join(handoff.root, "archives"), join(handoff.root, "outside")); await symlink(join(handoff.root, "outside"), join(handoff.root, "archives")); }
		if(label === "directory")
		{ await rm(artifact); await mkdir(artifact); }
		await assert.rejects(verifyPackageSetReceipt({ receiptPath: handoff.receiptPath }));
	});
});

test("receipt assembly preserves an existing receipt or sidecar without creating its missing companion", async t => {
	for(const suffix of ["", ".sha256"])
	{
		const handoff = await createPackageSetHandoff(t);
		const kept = `${handoff.receiptPath}${suffix}`, removed = `${handoff.receiptPath}${suffix ? "" : ".sha256"}`;
		const before = await readFile(kept);
		await rm(removed);
		await assert.rejects(writePackageSetReceipt({ root: handoff.root, ...handoff.receipt }), { code: "package-set-output-exists" });
		assert.deepEqual(await readFile(kept), before);
		await assert.rejects(readFile(removed), { code: "ENOENT" });
	}
});

test("automatic CLI selection retains unsigned status, supports separated archives and preserves cancellation", async t => {
	const handoff = await createPackageSetHandoff(t), headers = join(handoff.root, "headers");
	await mkdir(headers);
	for(const suffix of ["", ".sha256"]) await copyFile(`${handoff.receiptPath}${suffix}`, join(headers, `${packageSetReceiptName}${suffix}`));
	const args = ["verify", "--receipt", join(headers, packageSetReceiptName), "--artifacts", handoff.root];
	const outcome = await runCli({ argv: [...args, "--json"], handlers: { verify: verificationHandler }, environment: { LEAN_BRIDGE_PROJECT: "/missing", LEAN_BRIDGE_CONFIG: "/missing" } });
	assert.equal(outcome.exitCode, 0); assert.equal(outcome.response.project, null);
	assert.equal(outcome.response.result.verificationType, "local-package-set"); assert.equal(outcome.response.result.authenticated, false);
	const human = await runCli({ argv: args, handlers: { verify: verificationHandler }, environment: {} });
	assert.match(human.stdout, /local package-set consistency \(unsigned receipt\)/); assert.doesNotMatch(human.stdout, /runtime: undefined/);
	const controller = new AbortController(); controller.abort();
	await assert.rejects(readReceiptBytes("/does-not-exist", controller.signal), { name: "AbortError" });
	const cancelled = await runCli({ argv: args, handlers: { verify: verificationHandler }, signal: controller.signal, environment: {} });
	assert.equal(cancelled.exitCode, 130);
	const changed = { ...handoff.receipt, profiles: handoff.receipt.profiles.map(value => ({ ...value, runtimeIdentity: "0".repeat(64) })) };
	await writeFile(handoff.receiptPath, canonicalJson(changed));
	await writeFile(`${handoff.receiptPath}.sha256`, `${sha256(canonicalJson(changed))}  ${packageSetReceiptName}\n`);
	await assert.rejects(verifyPackageSetReceipt({ receiptPath: handoff.receiptPath }), { code: "package-set-runtime-mismatch" });
});

test("combined receipts reject cross-profile npm and Composer name collisions before exposing a new receipt", async t => {
	const handoff = await createPackageSetHandoff(t);
	for(const ecosystem of ["npm", "composer"])
	{
		const root = join(handoff.root, `combined-${ecosystem}`);
		const receipt = structuredClone(handoff.receipt);
		const original = receipt.packages.find(pkg => pkg.ecosystem === ecosystem && pkg.target !== "php-wasm" && pkg.role === "component");
		const renamed = receipt.packages.find(pkg => pkg.ecosystem === ecosystem && pkg.target === "php-wasm" && pkg.role !== "runtime");
		for(const item of receipt.packages.filter(pkg => pkg.target === "php-wasm"))
			for(const dependency of item.requires) if(dependency.ecosystem === ecosystem && dependency.name === renamed.name) dependency.name = original.name;
		renamed.name = original.name;
		const roots = [];
		for(const profile of receipt.profiles)
		{
			const prefix = profile.id; roots.push(prefix);
			await copyPackageSetHandoff(handoff.root, join(root, prefix));
			await rm(join(root, prefix, packageSetReceiptName)); await rm(join(root, prefix, `${packageSetReceiptName}.sha256`));
			await writePackageSetReceipt({ root: join(root, prefix), ...receipt, profiles: [profile], packages: receipt.packages.filter(pkg => pkg.profile === profile.id) });
		}
		await assert.rejects(writeCombinedPackageSet({ root, roots, component: receipt.component, source: receipt.source }), { code: "package-set-coordinate-conflict" });
		assert.deepEqual((await readdir(root)).sort(), roots.sort());
	}
});

const identityJson = value => {
	const sorted = item => Array.isArray(item) ? item.map(sorted)
		: item && typeof item === "object" ? Object.fromEntries(Object.keys(item).sort().map(key => [key, sorted(item[key])])) : item;
	return `${JSON.stringify(sorted(value), null, 2)}\n`;
};
const handoffRoutes = targets => [
	...(targets.some(target => !["npm", "php-wasm"].includes(target)) ? ["native"] : [])
	, ...(targets.includes("php-wasm") ? ["php-wasm"] : [])
	, ...(targets.includes("npm") ? ["owned-npm"] : [])
];
const isolatedDefinition = { engineIdentitySha256: "b".repeat(64), flakeLockSha256: "c".repeat(64), outputs: ["component-build-engine", "native-build-engine"] };
const hostTools = [{ tool: "lean", version: "Lean (version 4.32.2, commit f3b06c7)", sha256: "d".repeat(64) }, { tool: "cc", version: "gcc (Debian 14.2.0) 14.2.0", sha256: "e".repeat(64) }];

test("builder identities bind a claimed mode to the receipt's exact bytes and never establish trust", async t => {
	const handoff = await createPackageSetHandoff(t);
	const targets = [...new Set(handoff.receipt.packages.map(pkg => pkg.target))];
	const receiptBytes = await readReceiptBytes(handoff.receiptPath);
	const identityPath = join(handoff.root, builderIdentityName);
	const isolatedOptions = {
		mode: "isolated"
		, routes: handoffRoutes(targets)
		, targets
		, source: handoff.receipt.source
		, lakeSnapshot: { sha256: "a".repeat(64) }
		, definition: isolatedDefinition
	};
	const written = await writeBuilderIdentity({ root: handoff.root, ...isolatedOptions });
	assert.equal(validateBuilderIdentity(written), true);
	assert.equal(written.packageSetReceipt.sha256, sha256(receiptBytes));
	assert.deepEqual(written.definition.outputs, ["component-build-engine", "native-build-engine"], "the flake outputs the build ran are recorded");
	const isolated = await readBuilderIdentityClaim({ identityPath, receiptBytes, receipt: handoff.receipt });
	assert.deepEqual([isolated.status, isolated.claim, isolated.trusted], ["valid", "isolated", false]);
	await assert.rejects(writeBuilderIdentity({ root: handoff.root, mode: "isolated", routes: handoffRoutes(targets), targets, source: handoff.receipt.source, definition: isolatedDefinition })
		, error => error.code === "EEXIST", "an existing identity is never replaced");

	// Order and aliases do not change the bytes, so Docker and Nix builds of one source agree.
	const moved = join(handoff.root, "relocated");
	await copyPackageSetHandoff(handoff.root, moved);
	await rm(join(moved, builderIdentityName), { force: true });
	await writeBuilderIdentity({
		...isolatedOptions
		, root: moved
		, routes: [...handoffRoutes(targets)].reverse().concat("native")
		, targets: [...targets].reverse().map(target => target === "cpan" ? "perl" : target)
	});
	assert.deepEqual(await readFile(join(moved, builderIdentityName)), await readFile(identityPath));

	// A host build names the tools it used, sorted, with no paths.
	await rm(join(moved, builderIdentityName));
	const host = await writeBuilderIdentity({ root: moved, mode: "host", routes: handoffRoutes(targets), targets, source: handoff.receipt.source, toolchain: hostTools });
	assert.deepEqual(host.toolchain.map(tool => tool.tool), ["cc", "lean"]);
	assert.equal(host.definition, null);
	const hostClaim = await readBuilderIdentityClaim({ identityPath: join(moved, builderIdentityName), receiptBytes, receipt: handoff.receipt });
	assert.deepEqual([hostClaim.status, hostClaim.claim, hostClaim.trusted], ["valid", "host", false]);
});

test("missing, malformed, stripped, forged and conflicting builder identities claim unknown", async t => {
	const handoff = await createPackageSetHandoff(t);
	const targets = [...new Set(handoff.receipt.packages.map(pkg => pkg.target))].sort();
	const receiptBytes = await readReceiptBytes(handoff.receiptPath);
	const identityPath = join(handoff.root, builderIdentityName);
	const claim = () => readBuilderIdentityClaim({ identityPath, receiptBytes, receipt: handoff.receipt });
	const expectUnknown = async (status, label, pattern) => {
		const result = await claim();
		assert.deepEqual([result.status, result.claim, result.trusted], [status, "unknown", false], label);
		if(pattern) assert.match(result.diagnostics.join("\n"), pattern, label);
	};
	await expectUnknown("absent", "a handoff from before builder identities", /No builder identity/u);

	const host = await writeBuilderIdentity({ root: handoff.root, mode: "host", routes: handoffRoutes(targets), targets, source: handoff.receipt.source, toolchain: hostTools });
	const place = async (edit, text = null) => {
		const document = structuredClone(host);
		edit(document);
		await writeFile(identityPath, text ?? identityJson(document));
	};
	const malformed = [
		["a host record relabelled isolated", d => { d.mode = "isolated"; }, /locked definition, not host tools/u]
		, ["a forged isolated record with its tools stripped", d => { d.mode = "isolated"; d.toolchain = null; }, /builder definition fields must be closed/u]
		, ["a host record with its tools stripped", d => { d.toolchain = null; }, /names the tools it used/u]
		, ["a host record without lean", d => { d.toolchain = d.toolchain.filter(tool => tool.tool !== "lean"); }, /include lean/u]
		, ["a host record claiming a primitive npm route", d => { d.routes = ["native", "php-wasm", "primitive-npm"]; }, /no host build/u]
		, ["routes that do not cover the targets", d => { d.routes = ["native"]; }, /routes and targets disagree/u]
		, ["unsorted targets", d => { d.targets.reverse(); }, /sorted and unique/u]
		, ["an extra field", d => { d.trusted = true; }, /fields must be closed/u]
		, ["a local path in place of a hash", d => { d.toolchain[0].sha256 = "/usr/bin/cc"; }, /Invalid builder tool identity/u]
		, ["isolated outputs out of order", d => { d.mode = "isolated"; d.toolchain = null; d.definition = { ...isolatedDefinition, outputs: ["native-build-engine", "component-build-engine"] }; }, /flake output names/u]
		, ["an isolated output that is not a flake output name", d => { d.mode = "isolated"; d.toolchain = null; d.definition = { ...isolatedDefinition, outputs: ["/nix/store/x-engine"] }; }, /flake output names/u]
		, ["an isolated definition without outputs", d => { d.mode = "isolated"; d.toolchain = null; d.definition = { engineIdentitySha256: "b".repeat(64), flakeLockSha256: "c".repeat(64) }; }, /builder definition fields must be closed/u]
		, ["an unknown version", d => { d.schemaVersion = 2; }, /Unsupported builder identity/u]
	];
	for(const [label, edit, pattern] of malformed)
	{
		await place(edit);
		await expectUnknown("invalid", label, pattern);
	}
	// The locked engines: the native engines build every native target, and the npm effects engine
	// also builds PHP-Wasm packages with tasks or host imports.
	const isolated = (routes, targetList) => ({ ...structuredClone(host), mode: "isolated", toolchain: null, definition: isolatedDefinition, routes, targets: targetList });
	for(const target of ["c", "cpp", "cargo", "cpan", "maven", "nuget", "php-native", "pypi", "rubygems", "wit-wasi"])
		assert.equal(validateBuilderIdentity(isolated(["native-engine"], [target])), true, target);
	assert.equal(validateBuilderIdentity(isolated(["native-engine", "php-wasm", "primitive-npm"], ["c", "npm", "php-wasm"])), true);
	assert.equal(validateBuilderIdentity(isolated(["npm-effects"], ["php-wasm"])), true);
	assert.throws(() => validateBuilderIdentity(isolated(["native-engine"], ["npm"])), /routes and targets disagree/u);
	assert.throws(() => validateBuilderIdentity(isolated(["php-wasm"], ["c", "php-wasm"])), /routes and targets disagree/u);
	await place(() => {}, "{ not json");
	await expectUnknown("invalid", "unreadable JSON");
	await place(() => {}, JSON.stringify(host));
	await expectUnknown("invalid", "non-canonical bytes", /canonical JSON/u);

	await place(d => { d.packageSetReceipt.sha256 = "f".repeat(64); });
	await expectUnknown("conflicting", "a record copied from another handoff", /different package-set receipt/u);
	await place(d => { d.source.treeSha256 = "0".repeat(64); });
	await expectUnknown("conflicting", "a record for another source", /different source tree/u);
	await place(d => { d.targets = ["npm"]; d.routes = ["owned-npm"]; });
	await expectUnknown("conflicting", "a record for fewer targets", /differ from the receipt/u);
	await place(() => {});
	const valid = await claim();
	assert.deepEqual([valid.status, valid.claim, valid.trusted], ["valid", "host", false]);
	const other = await readBuilderIdentityClaim({ identityPath, receiptBytes: Buffer.from("{}\n"), receipt: handoff.receipt });
	assert.deepEqual([other.status, other.claim], ["conflicting", "unknown"], "a valid record beside a different receipt");
});

test("verify reports the builder claim beside the archives without trusting it", async t => {
	const handoff = await createPackageSetHandoff(t);
	const targets = [...new Set(handoff.receipt.packages.map(pkg => pkg.target))];
	const run = async () => {
		const args = ["verify", "--receipt", handoff.receiptPath];
		const json = await runCli({ argv: [...args, "--json"], handlers: { verify: verificationHandler }, environment: {} });
		const human = await runCli({ argv: args, handlers: { verify: verificationHandler }, environment: {} });
		assert.equal(json.exitCode, 0, "a builder record never decides whether the archives verify");
		assert.equal(json.response.result.verified, true);
		return {
			builder: json.response.result.builder
			, diagnostics: json.response.diagnostics
			, stdout: human.stdout
			, line: human.stdout.split("\n").find(line => line.startsWith("builder: "))
		};
	};
	const absent = await run();
	assert.equal(absent.builder, undefined, "a handoff without a record reports no claim, exactly as before records existed");
	assert.equal(absent.line, "builder: unknown (this handoff has no builder-identity.json)");

	await writeBuilderIdentity({ root: handoff.root, mode: "host", routes: handoffRoutes(targets), targets, source: handoff.receipt.source, toolchain: hostTools });
	const host = await run();
	assert.deepEqual([host.builder.status, host.builder.claim, host.builder.trusted], ["valid", "host", false]);
	assert.deepEqual(host.builder.toolchain.map(tool => tool.tool), ["cc", "lean"]);
	assert.equal(host.builder.definition, null);
	assert.equal(host.line, "builder: host, as claimed by builder-identity.json (a claim, not proof)");

	const identityPath = join(handoff.root, builderIdentityName);
	const forged = JSON.parse(await readFile(identityPath, "utf8"));
	forged.source.treeSha256 = "0".repeat(64);
	await writeFile(identityPath, identityJson(forged));
	const conflicting = await run();
	assert.deepEqual([conflicting.builder.status, conflicting.builder.claim, conflicting.builder.trusted], ["conflicting", "unknown", false]);
	assert.equal(conflicting.builder.toolchain, undefined, "a conflicting record reports no details");
	assert.match(conflicting.line, /^builder: unknown \(builder-identity\.json is conflicting: Builder identity names a different source tree\)$/u);
	assert.deepEqual(conflicting.diagnostics.map(item => [item.code, item.severity]), [["builder-identity-conflicting", "warning"]]);
	assert.match(conflicting.stdout, /^warning: builder-identity-conflicting: builder-identity\.json is conflicting/mu);
	assert.deepEqual([absent.diagnostics, host.diagnostics], [[], []], "a missing or valid record raises no warning");
	await writeFile(identityPath, "{ not json");
	const invalid = await run();
	assert.deepEqual(invalid.diagnostics.map(item => item.code), ["builder-identity-invalid"]);
});
