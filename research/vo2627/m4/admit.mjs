/**
 * Admission for the isolated M4 consumer. The caller supplies the approved
 * release separately. No hash inside a downloaded package can approve it.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const requireMatch = (ok, field) => {
	if(!ok) throw Object.assign(new Error("Rejected " + field), { field });
};
const file = (dir, name) => readFileSync(join(dir, name));
const hash = path => digest(readFileSync(path));
const select = (trusted, profile, route) => {
	const host = profile === "c" ? "c" : "node";
	requireMatch(["node-javascript", "node-typescript", "c"].includes(profile), "profile");
	requireMatch(trusted.version === 1 && trusted.bundle.version === 1, "release version");
	const c = trusted.bundle.contract;
	requireMatch(c.route === route && ["ordinary", "reviewed"].includes(route), "route");
	requireMatch(c.capability === "copied-values", "capability");
	requireMatch(c.scheme.version === 1 && c.scheme.transport === "vo-closed-copy-v1"
		&& c.scheme.carrier === 8 && c.scheme.wordBits === 64 && c.scheme.endian === "little"
		&& c.scheme.platform === "linux-x64" && process.platform === "linux" && process.arch === "x64", "ABI");
	if(host === "node") requireMatch(hash(process.execPath) === c.stamps.node, "Node runtime");
	return host;
};

/**
 * Verify the archive before extracting any entry.
 *
 * @param trusted - Independent release record.
 * @param path - Local archive file.
 * @param profile - Intended caller.
 * @param route - Approved authoring route.
 */
export function admitArchive(trusted, path, profile, route)
{
	const host = select(trusted, profile, route);
	requireMatch(hash(path) === trusted.archives[host].sha256, "archive");
}

/**
 * Admit only the original M1 bytes under the legacy path. Old packages
 * use their own loaders, runtime and installed signatures without conversion.
 *
 * @param reference - Independent M1 report.
 * @param root - Relocated handoff.
 * @param host - Legacy package format.
 */
export function admitLegacy(reference, root, host)
{
	requireMatch(host === "npm" || host === "c", "legacy profile");
	if(host === "c")
	{
		for(const [name, sha] of Object.entries(reference.archives))
			requireMatch(hash(join(root, name)) === sha, "legacy C archive");
		requireMatch(hash(join(root, "package-set-receipt.json")) === reference.reports[0].receiptSha256, "legacy C receipt");
	}
	else
	{
		for(const item of [reference.receipt.package, reference.receipt.runtime])
			requireMatch(hash(join(root, item.archive)) === item.sha256, "legacy npm archive");
		requireMatch(hash(join(root, "component-package-receipt.json")) === reference.receiptSha256, "legacy npm receipt");
	}
}

/**
 * Traverse only regular files and directories. Validate every installed
 * byte before the harness starts a consumer or invokes its compiler.
 *
 * @param trusted - Independent release record.
 * @param dir - Root of the installed package.
 * @param profile - Intended consumer.
 * @param route - Intended authoring route.
 */
export function admitInstalled(trusted, dir, profile, route)
{
	const host = select(trusted, profile, route);
	const { bundle } = trusted, c = bundle.contract;
	const seen = new Map();
	const walk = base => {
		const directory = join(dir, base);
		requireMatch(lstatSync(directory).isDirectory(), "directory");
		for(const name of readdirSync(directory))
		{
			const relative = join(base, name), path = join(dir, relative);
			const info = lstatSync(path);
			if(info.isDirectory()) walk(relative);
			else
			{
				requireMatch(info.isFile() && info.nlink === 1, relative);
				seen.set(relative, hash(path));
			}
		}
	};
	walk("");
	requireMatch(seen.get("receipt.json") === trusted.archives[host].receipt, "receipt");
	const receipt = JSON.parse(file(dir, "receipt.json"));
	requireMatch(receipt.version === 1 && receipt.host === host && receipt.profiles.includes(profile), "profile");
	requireMatch(receipt.identity === bundle.identity, "identity");
	requireMatch(seen.size === Object.keys(receipt.inventory).length + 1, "file count");
	for(const [name, sha] of Object.entries(receipt.inventory)) requireMatch(seen.get(name) === sha, name);
	const metadata = name => JSON.parse(file(dir, "metadata/" + name));
	requireMatch(seen.get("metadata/bundle.json") === receipt.bundle
		&& JSON.stringify(metadata("bundle.json")) === JSON.stringify(bundle), "bundle");
	for(const [name, sha] of Object.entries({
		"layout.json": c.layout, "sizes.txt": c.sizes, "plans.json": c.plans
		, "table.json": bundle.table, "api.binding-ir.v5.json": c.ir
	}))
		requireMatch(seen.get("metadata/" + name) === sha, name);
	const ir = metadata("api.binding-ir.v5.json"), plan = metadata("plans.json")[profile].plan;
	requireMatch(ir.schemaVersion === 5 && ir.kind === "lean-closed-copy"
		&& ir.ownership === "copy" && ir.capabilities.length === 0, "IR");
	requireMatch(plan.route === route && plan.generator.id === profile && plan.ir === c.ir
		&& plan.bindings === c.bindings && plan.surface === c.signature, "signature");
	requireMatch((route === "reviewed" ? c.review === c.ir : c.review === null)
		&& (seen.get("metadata/review.json") ?? null) === c.review, "review");
	requireMatch(metadata("table.json").identity === bundle.identity, "runtime identity");
	requireMatch(seen.get(host === "c" ? "lib/probe.o" : "internal/runner") === bundle.runtime[host], "runtime");
	if(host === "node") requireMatch(seen.get("internal/table.json") === bundle.table, "Node table");
	return c.signature;
}
