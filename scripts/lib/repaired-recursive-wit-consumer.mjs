/** @file Reinstall the released recursive SDKs in a networkless compiler-free (apart from host C/C++) consumer. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdir,mkdtemp,open,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {witRecursiveCallableDocumentation} from "../../tests/helpers/wit-recursive-callable-docs.mjs";
import {witRecursiveProgramSources,witRecursiveTyped} from "./candidate-wit-recursive-build.mjs";
import {checkRecursiveWitStages} from "./successor-wit-recursive-sdk.mjs";
export const recursiveConsumerImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Check both recursive WIT installations against the author builds.
 *
 * @param installs - Isolated consumer observations.
 * @param rows - Verified author route builds.
 */
export function checkRecursiveConsumers(installs,rows)
{
	assert.deepEqual(rows.map(r=>r.path),["ordinary-source","reviewed-ir"]);assert.equal(installs.length,2);
	for(const [i,r] of rows.entries())
	{
		const v=installs[i];assert.deepEqual([v.path,v.archive,v.decoy,v.faults],[r.path,r.archive.sha256,rows[1-i].archive.sha256,r.faults]);
		assert.deepEqual(Object.keys(v.probes).sort(),Object.keys(r.probes).sort());
		for(const [n,p] of Object.entries(v.probes))
		{
			assert.equal(p.sourceSha256,r.programs[n==="boundary.so"?"boundary":n]);assert.match(p.executableSha256,/^[0-9a-f]{64}$/u);
		}
		checkRecursiveWitStages(v.stages,r.libraries,Object.keys(r.programs).sort(),{typed: r.typed,values: r.values,documentation: r.documentation});
	}
}
/**
 * Run the recursive WIT applications from the original packages.
 *
 * @param root - Directory of the authenticated upload.
 * @param rows - Package records by author route.
 */
export async function reinstallRecursiveConsumers(root,rows)
{
	const scratch=await mkdtemp(join(tmpdir(),"recursive-wit-consumer-"));
	try
	{
		const opts={cwd: scratch,timeout: 480000,encoding: "utf8",maxBuffer: 4<<20};
		const typed=await readFile(witRecursiveTyped,"utf8"),docs=await witRecursiveCallableDocumentation(),manifest=[],files=["lib","check.mjs","witness.json"];
		await mkdir(join(scratch,"lib"));
		await copyFile(new URL("candidate-deployment-digest.mjs",import.meta.url),join(scratch,"lib/candidate-deployment-digest.mjs"));await copyFile(new URL("stock-clean-exec.mjs",import.meta.url),join(scratch,"lib/stock-clean-exec.mjs"));
		await copyFile(new URL("../reinstall-recursive-wit-sdk.mjs",import.meta.url),join(scratch,"check.mjs"));
		for(const [i,r] of rows.entries())
		{
			const base=join(root,"first",r.path),{bindingIr}=JSON.parse(await readFile(join(base,"model.json")));
			const sources=witRecursiveProgramSources(bindingIr,typed,docs);
			for(const [n,text] of Object.entries(sources))
			{
				assert.equal(sha256(text),r.programs[n]);const file=i+"-"+n+".c";files.push(file);await writeFile(join(scratch,file),text,{flag: "wx"});
			}
			const tar=i+".tar.gz";files.push(tar);await copyFile(join(base,"handoff",r.archive.path),join(scratch,tar),constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);
			manifest.push({path: r.path,archive: r.archive.sha256,runtime: r.runtime,libraries: r.libraries,programs: r.programs,expected: {typed: r.typed,values: r.values,documentation: r.documentation},faults: r.faults});
		}
		await writeFile(join(scratch,"witness.json"),JSON.stringify(manifest),{flag: "wx"});
		execFileSync("/usr/bin/tar",["-cf","payload.tar",...files],opts);
		const fd=await open(join(scratch,"payload.tar"));try
		{
			const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;if(cpu!==undefined)assert.match(cpu,/^\d+$/u);
			const out=runCleanStockApplication("docker",["run","--rm","--pull=never","--network=none","--read-only","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus",cpu]:[],"--memory=2048m","--tmpfs","/tmp:rw,exec,size=1100m","--workdir","/tmp","-i","--entrypoint","/bin/sh",recursiveConsumerImage,"-ec","tar -xf -; exec timeout 420 node check.mjs"],{...opts,stdio: [fd.fd,"pipe","pipe"]});
			const installs=JSON.parse(out);checkRecursiveConsumers(installs,rows);return installs;
		}finally
		{await fd.close();}
	}finally
	{await rm(scratch,{recursive: true});}
}
