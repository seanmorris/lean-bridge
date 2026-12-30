/**
 * Produce separate deterministic runtime and component archives. Verify the
 * approved underlying Wasm archives before extracting any compiler input.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { generate } from "./generate.mjs";
import { hash, names, project } from "./selection.mjs";

const here = import.meta.dirname;
/**
 * Parse a JSON document.
 *
 * @param path - Absolute path.
 */
export const read = path => JSON.parse(readFileSync(path));
/**
 * Read generator bytes.
 *
 * @param name - Source name.
 */
export const local = name => readFileSync(join(here, name));
/**
 * Read an independent approval.
 *
 * @param route - Producer mode.
 * @param key - Evidence record.
 */
export const evidence = (route, key) => read(join(here, "evidence", route, key + ".json"));
export const runtimeName = "@vo/browser-runtime";
/**
 * Name a generated companion.
 *
 * @param role - Domain.
 */
export const companion = role => "@vo/" + role + "-browser";
export const roles = ["ticket", "yaml"];
const version = "0.1.0";
const runtimeFiles = {
	"package.json": canonical({
		name: runtimeName, private: true, version, type: "module"
		, exports: { ".": "./lifetime.mjs", "./channel": "./channel.mjs" }
	})
	, "lifetime.mjs": local("lifetime.mjs")
	, "channel.mjs": local("channel.mjs")
};
const fileHashes = files => Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, digest(bytes)]));

/**
 * Measure the exact closed set of installed files. Reject links and aliases.
 *
 * @param root - Package root.
 */
export function inventory(root)
{
	const files = Object.create(null);
	const visit = relative => {
		const base = join(root, relative);
		assert.ok(lstatSync(base).isDirectory());
		for(const name of readdirSync(base))
		{
			const key = join(relative, name), path = join(root, key);
			const stat = lstatSync(path);
			if(stat.isDirectory()) visit(key);
			else
			{
				assert.ok(stat.isFile() && stat.nlink === 1);
				files[key] = digest(readFileSync(path));
			}
		}
	};
	visit("");
	return { ...files };
}

/**
 * Authenticate both previously built components and the exact shared runtime.
 *
 * @param route - Ordinary or reviewed producer.
 * @param base - Staged archive directory.
 */
export function approveBase(route, base)
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const approved = {};
	for(const role of roles)
	{
		const record = evidence(route, role);
		assert.equal(record.schemaVersion, 1);
		assert.equal(record.kind, "lean-bridge-package-set-receipt");
		const [profile] = record.profiles;
		assert.equal(profile.id, "javascript-wasm-owned-v1");
		assert.equal(record.packages.length, 2);
		for(const item of record.packages)
		{
			const runtime = item.role === "runtime", name = runtime ? "wasm" : role;
			assert.equal(item.name, runtime ? "@lean-bridge/runtime" : names[role]);
			assert.equal(item.profile, profile.id);
			assert.equal(item.runtimeIdentity, profile.runtimeIdentity);
			assert.equal(item.artifacts.length, 1);
			const archive = readFileSync(join(base, name + ".tgz"));
			assert.equal(digest(archive), item.artifacts[0].sha256, "wrong base archive");
			assert.equal(archive.length, item.artifacts[0].bytes);
			const entry = { sha256: digest(archive), name: item.name, version: item.version, runtime: item.runtimeIdentity };
			if(approved[name]) assert.deepEqual(entry, approved[name]);
			approved[name] = entry;
		}
	}
	assert.equal(Object.keys(approved).length, 3);
	return approved;
}

/**
 * Recompute the route selection and expected generated files from the
 * verified Wasm metadata. The base release cannot authorize a companion.
 *
 * @param route - Approved producer mode.
 * @param role - Component domain.
 * @param root - Directory of admitted Wasm package.
 * @param base - Independently checked base records.
 */
export function derive(route, role, root, base)
{
	const ir = read(join(root, "metadata/compiler/binding-ir.json"));
	const manifest = read(join(root, "binding-manifest.json"));
	const pkg = read(join(root, "package.json"));
	const record = evidence(route, role);
	const selection = project(role, ir);
	assert.equal(hash(ir), record.profiles[0].bindingIrSha256);
	assert.equal(manifest.bindingIrSha256, selection.ir);
	assert.equal(selection.component, record.component.id);
	assert.equal(pkg.name, names[role]);
	assert.equal(pkg.version, base[role].version);
	assert.equal(pkg.dependencies["@lean-bridge/runtime"], base.wasm.version);
	for(const { op } of selection.sites) assert.ok(manifest.exports.includes(op));
	const request = {
		version: 1, kind: "vo-browser-request", route, selection, base: base[role]
		, source: record.source.treeSha256, receipt: hash(record), runtime: base.wasm
		, wasm: digest(readFileSync(join(root, "internal/component.so.wasm")))
		, layout: hash(manifest)
		, host: "dedicated-worker-or-document"
		, transport: "owned-wasm-v1"
	};
	const runtime = hash(fileHashes(runtimeFiles));
	const generator = hash(["selection.mjs", "generate.mjs"].map(name => digest(local(name))));
	const identity = hash({ request, runtime, generator });
	const code = generate(selection, identity);
	const offer = {
		kind: "vo-browser-offer", version: 1, route, identity, runtime, generator
		, request: hash(request), files: fileHashes(code)
		, dispatch: selection.sites.map(site => [site.identity, site.method, site.action])
	};
	const files = {
		...code, "request.json": canonical(request), "receipt.json": canonical(offer)
		, "package.json": canonical({
			name: companion(role), version, type: "module", private: true
			, peerDependencies: { [runtimeName]: version, [names[role]]: pkg.version }
			, exports: {
				".": { types: "./index.d.mts", import: "./index.mjs" }
				, "./client": { types: "./client.d.mts", import: "./client.mjs" }
				, "./worker": "./worker.mjs"
			}
		})
	};
	return { request, offer, files, inventory: fileHashes(files) };
}

const pack = (output, temp, name, files) => {
	const cwd = join(temp, name);
	for(const [key, contents] of Object.entries(files))
	{
		const path = join(cwd, "package", key);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, contents, { mode: 0o644 });
	}
	const dest = resolve(output, name + ".tgz");
	const flags = ["--sort=name", "--mtime=@0", "--numeric-owner", "--owner=0", "--group=0", "--mode=u+rwX,go+rX,go-w"];
	execFileSync("tar", [...flags, "-czf", dest, "package"], { cwd });
	return { sha256: digest(readFileSync(dest)), files: fileHashes(files) };
};

/**
 * Build in empty directories, entirely from independently approved inputs.
 *
 * @param route - Producer mode.
 * @param base - Base tarballs.
 * @param temp - Private generation area.
 * @param output - Empty destination.
 */
export function build(route, base, temp, output)
{
	const approved = approveBase(route, base);
	mkdirSync(temp);
	mkdirSync(output);
	const archives = { runtime: pack(output, temp, "runtime", runtimeFiles) };
	const inputs = {}, approvals = {};
	for(const [key, record] of Object.entries(approved))
	{
		const cwd = join(temp, "base-" + key);
		mkdirSync(cwd);
		execFileSync("tar", ["-xzf", resolve(base, key + ".tgz"), "--no-same-owner"], { cwd });
		const root = join(cwd, "package");
		inputs[key] = { ...record, files: inventory(root) };
		if(key === "wasm") continue;
		const { files, offer } = derive(route, key, root, approved);
		approvals[key] = hash(offer);
		archives[key] = pack(output, temp, key, files);
	}
	const release = { version: 1, route, archives, inputs, approvals };
	writeFileSync(join(output, "release.json"), canonical(release));
}
