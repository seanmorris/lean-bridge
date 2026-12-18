/** @file Resolve the original WIT application from first-build bytes and send only installed inputs to the consumer. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdir,mkdtemp,open,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {installWitSdk} from "./successor-wit-install.mjs";
import {witRoutes} from "./successor-wit-fixtures.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Recompile only the downstream C programs; prove the moved executable loads all six libraries from its new SDK.
 *
 * @param suite - Original guest suite.
 * @param ref - Authenticated reference callers.
 * @param root - Checked hosted archive.
 * @param comparison - Authenticated first/second-build comparison.
 */
export async function reinstallWitSdk(suite,ref,root,comparison)
{
	assert.deepEqual(comparison.rows.map(x=>x.route),witRoutes);
	const scratch=await mkdtemp(join(tmpdir(),"lb-stock-wit-repair-")),rows=[],image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
	try
	{
		const {reports}=JSON.parse(await readFile(join(root,"first/report.json")));
		for(const [i,built] of comparison.rows.entries())
		{
			const dir=join(root,"first",built.route),artifactRoot=join(dir,"handoff"),report=reports[i];
			const {caller,libraries,name,expected}=await installWitSdk({suite,ref,row: ref.rows[i],built,report,dir,artifactRoot,repair: comparison.product===workshopPackageProduct});
			assert.equal(sha256(caller),built.caller);await writeFile(join(scratch,i+".c"),caller,{flag: "wx"});
			await copyFile(join(artifactRoot,built.archive.path),join(scratch,i+".tar.gz"),constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);
			rows.push({name,route: built.route,archive: built.archive.sha256,runtime: built.runtime,caller: built.caller,libraries,expected});
		}
		const result=await runStockWitClients(scratch,suite,rows,image);
		for(const [i,r] of result.rows.entries())
		{
			const v=rows[i];assert.deepEqual([r.route,r.archive,r.caller,r.decoy],[v.route,v.archive,v.caller,rows[1-i].archive]);assert.match(r.binary,/^[0-9a-f]{64}$/u);
			assert.deepEqual(r.stages.map(s=>s.stage),["installed","relocated","reoccupied"]);
			for(const s of r.stages)assert.deepEqual([s.observed,s.selected],[v.expected,v.libraries]);
		}
		return result;
	}
	finally
	{await rm(scratch,{recursive: true});}
}
/**
 * Run two staged public C programs using only the prepared inputs. Callers validate the result against their own contract.
 *
 * @param scratch - Temporary consumer workspace.
 * @param suite - Selected WIT application suite.
 * @param rows - Verified SDK package records.
 * @param image - Container image for the isolated client.
 */
export async function runStockWitClients(scratch,suite,rows,image)
{
	await writeFile(join(scratch,"witness.json"),JSON.stringify({suite,rows}),{flag: "wx"});await mkdir(join(scratch,"lib"));
	await copyFile(new URL("../reinstall-wit-sdk.mjs",import.meta.url),join(scratch,"check.mjs"));
	await copyFile(new URL("candidate-deployment-digest.mjs",import.meta.url),join(scratch,"lib/candidate-deployment-digest.mjs"));await copyFile(new URL("stock-clean-exec.mjs",import.meta.url),join(scratch,"lib/stock-clean-exec.mjs"));
	const opts={cwd: scratch,timeout: 420000,encoding: "utf8",maxBuffer: 4<<20};let stdout;
	if(image)
	{
		assert.match(image,/^sha256:[0-9a-f]{64}$/u);
		execFileSync("/usr/bin/tar",["-cf","payload.tar","check.mjs","lib","witness.json","0.c","0.tar.gz","1.c","1.tar.gz"],opts);
		const fd=await open(join(scratch,"payload.tar"));try
		{
			const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;if(cpu!==undefined)assert.match(cpu,/^\d+$/u);
			stdout=runCleanStockApplication("docker",["run","--rm","--pull=never","--network=none","--read-only","--cpus=1",...cpu?["--cpuset-cpus",cpu]:[],"--cpu-shares=64","--memory=2048m","--tmpfs","/tmp:rw,exec,size=1100m","--workdir","/tmp","-i","--entrypoint","/bin/sh",image,"-ec","tar -xf -; exec timeout 360 node check.mjs"],{...opts,stdio: [fd.fd,"pipe","pipe"]});
		}finally
		{await fd.close();}
	}
	else stdout=runCleanStockApplication(process.execPath,["check.mjs"],opts);
	const result=JSON.parse(stdout);assert.equal(result.suite,suite);assert.equal(result.rows.length,2);
	return result;
}
