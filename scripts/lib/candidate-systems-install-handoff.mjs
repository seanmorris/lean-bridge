/** @file Test an authenticated downstream host-null handoff without using the Lean source or linker overrides. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {deploymentFileHash,installedCMakeProject,observeCMakeInstall} from "./candidate-systems-cmake-install.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";

const callerHashes={
	c: "feccb60da9d585d35d45760f96e77be2d5b1e1b5feb59b5e96461e5f98d977f6"
	, cpp: "18fcf54dd8c944a5b60c819147c0f1fab6dfe9d1a9e08053841e1bdf61b01d59"
	, "wit-wasi": "a7788b5d0b9ba3300cd35932d9deaffdd5fd51c722243ade7757f8c88e3e868a"
};
const cases=["c/config","c/pkg-config","cpp/config","cpp/pkg-config","wit-wasi/pkg-config"];
const digest=/^[a-f0-9]{64}$/u;

/**
 * For a caller in prefix/bin, every search directory must travel with the SDK.
 *
 * @param search - ELF dynamic search tags and their individual path entries.
 */
export const portableSearch=search=>search.length>0&&search.every(entry=>entry.paths.length>0&&entry.paths.every(path=>{
	const [head,...parts]=path.split("/");if(!["$ORIGIN","${ORIGIN}"].includes(head))return false;
	let depth=1;
	for(const part of parts)
	{
		if(part==="..")
		{if(--depth<0)return false;}
		else if(part&&part!==".")
		{
			if(part.includes("$"))return false;
			depth++;
		}
	}
	return true;
}));

/**
 * Validate all five complete executions, then report where each installed application first failed.
 * Executable hashes can vary between builds because CMake embeds the unique absolute build path.
 * Only the absolute probe root and these variable hashes are omitted; the moved binary must be identical.
 *
 * @param rows - Live probe results, including raw executables and loader selections.
 */
export function installedHandoffVerdict(rows)
{
	assert.deepEqual(Object.keys(rows).sort(),cases);
	const results={};
	for(const id of cases)
	{
		const [profile,mode]=id.split("/"),r=rows[id];
		assert.match(r.archive,digest);assert.equal(r.caller,callerHashes[profile]);
		assert.equal(r.project,sha256(installedCMakeProject(profile,mode)));
		const {built,installed,relocated}=r;
		assert.equal(built.exit,0);assert.equal(installed.executable,relocated.executable);
		assert.deepEqual(installed.search,relocated.search);
		const stages={};
		for(const [name,stage] of Object.entries({built,installed,relocated}))
		{
			const {executable,...observed}=stage;assert.match(executable,digest);
			assert.ok(Array.isArray(stage.search));
			for(const entry of stage.search)
			{
				assert.ok(["RUNPATH","RPATH"].includes(entry.tag)&&Array.isArray(entry.paths)&&entry.paths.every(s=>typeof s==="string"));
			}
			if(stage.exit===0)
			{
				assert.equal(stage.missing,undefined);
				assert.equal(stage.checks,systemsHostNull[profile].checks);
				for(const lib of ["lib/libleanshared.so","lib/liblean_bridge_native.so","lib/libhost_null_demo.so"])
					assert.match(stage.selected[lib],digest);
				assert.ok(Object.keys(stage.selected).some(k=>/^lib\/libcomponent_[0-9a-f]+\.so$/u.test(k)));
				if(profile==="wit-wasi")assert.match(stage.selected["lib/libhost_null_demo_wasmtime.so"],digest);
				assert.deepEqual(stage.selected,built.selected);
			}
			else
			{
				assert.equal(stage.checks,undefined);assert.equal(stage.selected,undefined);
				assert.equal(stage.exit,127);assert.ok(Object.hasOwn(built.selected,"lib/"+stage.missing));
			}
			stages[name]=observed;
		}
		const firstFailure=installed.exit!==0?"install":relocated.exit!==0?"move":null;
		const nonportableSearch=firstFailure===null&&!portableSearch(installed.search);
		results[id]={archive: r.archive,caller: r.caller,project: r.project,sameInstalledBinary: true,firstFailure,...nonportableSearch?{nonportableSearch}: {},...stages};
	}
	return {status: Object.values(results).every(r=>r.firstFailure===null&&!r.nonportableSearch)?"passed":"blocked",results};
}

/**
 * Require a separately trusted receipt hash, not merely a self-consistent release and sidecar.
 *
 * @param handoff - Directory containing the complete prepared host-null package set.
 * @param expected - SHA-256 from the trusted release/producer.
 */
export async function testInstalledHandoff(handoff,expected)
{
	assert.match(expected,digest);const receiptPath=join(handoff,"package-set-receipt.json");
	assert.equal(await deploymentFileHash(receiptPath),expected);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath});
	assert.equal(result.receiptSha256,expected);
	const rows={};
	for(const id of cases)
	{
		const [profile,mode]=id.split("/"),{ext}=systemsHostNull[profile];
		const caller=await readFile(new URL("../../tests/fixtures/host-null-consumers/"+profile+"."+ext,import.meta.url));
		assert.equal(sha256(caller),callerHashes[profile]);
		const pkgs=receipt.packages.filter(p=>p.target===profile&&p.role==="component");
		assert.equal(pkgs.length,1);assert.equal(pkgs[0].artifacts.length,1);
		const [a]=pkgs[0].artifacts;assert.equal(a.path,"archives/host-null-demo-1.0.0-"+profile+".tar.gz");
		rows[id]={archive: a.sha256,...await observeCMakeInstall(join(handoff,a.path),profile,mode,caller)};
	}
	return {receipt: expected,...installedHandoffVerdict(rows)};
}
