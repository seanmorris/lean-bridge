/** @file Prepare a private, offline Node project from the two demo handoffs. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { packageSetReceiptName, readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";

const [destination, discount, matching] = process.argv.slice(2);
if(!destination || !discount || !matching) throw Error("Expected a new directory and the discount and matching npm handoffs");
const root = resolve(destination);
const packages = join(root, "packages");
const dependencies = {};
const receipts = {};
const audits = {};
const { demos } = JSON.parse(await readFile("demos/manifest.json", "utf8"));
await mkdir(root);
try
{
	await mkdir(packages);
	for(const [name, dir] of Object.entries({ discount, matching }))
	{
		const demo = "demos/lean-" + name;
		const info = JSON.parse(await readFile(join(demo, "runtime/package-info.json"), "utf8"));
		const receiptPath = join(dir, packageSetReceiptName);
		const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
		assert.equal(result.receiptSha256, info.receipt, name + " differs from the recorded demo");
		receipts[name] = info.receipt;
		assert.equal(receipt.component.name, name);
		assert.equal(receipt.packages.length, 2);
		for(const pkg of receipt.packages)
		{
			assert.equal(pkg.target, "npm");
			assert.equal(pkg.name, pkg.role === "runtime" ? "@lean-bridge/runtime" : info.name);
			assert.equal(pkg.artifacts.length, 1);
			const [{ path }] = pkg.artifacts;
			assert.match(path, /^[@A-Za-z0-9_.+-]+\.tgz$/u);
			const spec = "file:packages/" + path;
			if(Object.hasOwn(dependencies, pkg.name)) assert.equal(dependencies[pkg.name], spec);
			else await copyFile(join(dir, path), join(packages, path));
			dependencies[pkg.name] = spec;
		}
		await copyFile(receiptPath, join(packages, name + ".json"));
		const auditDir = join(root, "audit", name);
		await mkdir(auditDir, { recursive: true });
		const auditBytes = await readFile(join(demo, "runtime/proof-audit.json"));
		const audit = JSON.parse(auditBytes);
		const entry = demos.find(d => d.slug === "lean-" + name);
		assert.equal(audit.assurance, entry.guarantee);
		assert.deepEqual(audit.theorems, entry.theorems);
		audits[name] = createHash("sha256").update(auditBytes).digest("hex");
		await writeFile(join(auditDir, "proof-audit.json"), auditBytes);
		const moduleFile = entry.module + ".lean";
		for(const file of [moduleFile, "lakefile.toml", "lean-toolchain", "lean-bridge.exports.json", "Proof.lean"])
			await copyFile(join(demo, file), join(auditDir, file));
		await copyFile(join(demo, "example.mjs"), join(root, name + ".mjs"));
	}
	assert.equal(Object.keys(dependencies).length, 3);
	for(const file of ["host.mjs", "compare.mjs", "run.mjs", "penny.json"])
		await copyFile(join("demos/lean-discount/differential", file), join(root, file));
	for(const file of ["README.md", "verify.mjs", "shared-memory.mjs"])
		await copyFile(new URL(file, import.meta.url), join(root, file));
	await copyFile("LICENSE", join(root, "LICENSE"));
	const project = { name: "lean-bridge-adoption-trial", private: true, type: "module", dependencies, receipts, audits };
	await writeFile(join(root, "package.json"), JSON.stringify(project, null, 2) + "\n");
	execFileSync(process.execPath, ["verify.mjs"], { cwd: root, stdio: "inherit" });
}
catch(error)
{
	await rm(root, { recursive: true, force: true });
	throw error;
}
