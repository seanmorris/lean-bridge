/** @file Exercise the installed inventory against private, disposable handoffs. */
import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, mkdtemp, open, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { packageSetReceiptName, readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { checkClientSets } from "./check-client-sets.mjs";

const copySet = async (path, dest, legacy) => {
	const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(path, packageSetReceiptName) });
	const archives = receipt.packages.flatMap(pkg => pkg.artifacts.map(a => a.path));
	const files = [packageSetReceiptName, packageSetReceiptName + ".sha256", ...archives];
	if(legacy) files.push("component-package-receipt.json");
	for(const file of files)
	{
		await mkdir(dirname(join(dest, file)), { recursive: true });
		await copyFile(join(path, file), join(dest, file), constants.COPYFILE_EXCL);
	}
	return archives;
};

const changeByte = async path => {
	const file = await open(path, "r+");
	try
	{
		const byte = Buffer.alloc(1);
		assert.equal((await file.read(byte, 0, 1, 0)).bytesRead, 1);
		byte[0] ^= 1;
		assert.equal((await file.write(byte, 0, 1, 0)).bytesWritten, 1);
	}
	finally
	{ await file.close(); }
};

const exercise = async (path, family, row, dest) => {
	const { receiptKind } = row.identity;
	const archives = await copySet(path, dest, receiptKind === "component");
	const check = async (sample, expected) => {
		const checked = await checkClientSets({ reports: [{ family, rows: [sample] }], issues: [] }, () => dest);
		if(!expected)
		{
			assert.deepEqual(checked.issues, []);
			assert.equal(checked.matches.length, 1);
			return;
		}
		assert.equal(checked.matches.length, 0, "Unexpected match: " + expected);
		assert.equal(checked.issues.length, 1);
		assert.match(checked.issues[0].message, expected);
	};
	await check(row);
	const receipt = join(dest, packageSetReceiptName);
	await rename(receipt, receipt + ".missing");
	await check(row, /ENOENT.*package-set-receipt\.json/u);
	await rename(receipt + ".missing", receipt);
	const stale = structuredClone(row);
	if(receiptKind === "archives-only")
	{
		const archive = stale.identity.archives[0];
		archive.sha256 = flip(archive.sha256);
		await check(stale, /Stale archive identity/u);
	}
	else
	{
		stale.identity.binding = flip(stale.identity.binding);
		await check(stale, /Stale binding identity/u);
	}
	for(const archive of archives)
	{
		const file = join(dest, archive);
		await changeByte(file);
		await check(row, /Archive differs from the package-set receipt/u);
		await changeByte(file);
	}
	return { missingReceipt: true, stale: receiptKind === "archives-only" ? "archive" : "binding", changedArchives: archives };
};

const flip = hash => (hash[0] === "0" ? "1" : "0") + hash.slice(1);

/**
 * Test one copy per matched package set. Leave failures visible alongside
 * missing client results and keep going after an unrelated handoff fails.
 *
 * @param data - Installed observations, including the original identities.
 * @param result - Matching handoffs and the shared list of issues.
 * @param locate - Locate a handoff by target, route, and example.
 */
export async function checkHandoffControls(data, result, locate)
{
	const rows = new Map();
	for(const { family, rows: observations } of data.reports)
		for(const row of observations) rows.set([row.profile, row.route, row.name].join("/"), { family, row });
	const seen = new Set(), controls = [];
	for(const { label, target } of result.matches)
	{
		const { family, row } = rows.get(label);
		const key = [target, row.route, row.name];
		const id = key.join("/");
		if(seen.has(id)) continue;
		seen.add(id);
		try
		{
			const dest = await mkdtemp(join(tmpdir(), "handoff-check-"));
			try
			{ controls.push({ id, ...await exercise(locate(...key), family, row, dest) }); }
			finally
			{ await rm(dest, { recursive: true, force: true }); }
		}
		catch(error)
		{ result.issues.push({ label: id + "/controls", message: error.message }); }
	}
	return controls;
}
