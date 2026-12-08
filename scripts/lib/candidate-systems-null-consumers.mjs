/** @file Run fresh offline downstream applications without Lean, separating normal loader behavior from a path override. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,rename,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";

/**
 * Install each public caller, remove sources and handoffs, move the entire application, then execute it.
 * Preserve a path-dependent failure rather than mislabelling the override as transparent relocation.
 *
 * @param opts - Authenticated original route inputs.
 * @param opts.cwd - Candidate tools and public callers, never the working directory of an installed application.
 * @param opts.handoff - Original package set.
 * @param opts.dep - Original offline Cargo dependency archive.
 * @param opts.receipt - Matched release receipt.
 * @param opts.vendor - Verified Cargo lock and registry.
 * @param opts.source - Read original source for an exact downstream public caller.
 * @param opts.data - Independently checked archive closures.
 */
export async function runSystemsNullConsumers({cwd,handoff,dep,receipt,vendor,source,data})
{
	const load=p=>import(pathToFileURL(join(cwd,"tests/helpers",p+".mjs")).href);
	const {copiedCleanEnvironment,installCopiedConsumer,nativeFixtureEnvironment}=await load("copied-fixture-install");
	const {verifyFinContainerEdgeArchiveClosure,verifyFinContainerEdgeFileClosure}=await load("fin-container-edge-closure");
	const {hostNullSystemsWitTypes}=await load("host-null-systems-installed"),env=nativeFixtureEnvironment(Object.keys(systemsHostNull));
	const out={};
	for(const [p,{target,ext,checks}] of Object.entries(systemsHostNull))
	{
		const tmp=await mkdtemp(join(tmpdir(),"lb-systems-null-client-")),stage=join(tmp,"staging"),moved=join(tmp,"deployed");
		try
		{
			const packages=receipt.packages.filter(x=>x.target===target);assert.equal(packages.length,1);
			const [pkg]=packages,[a]=pkg.artifacts,local=join(stage,"handoff"),f=join(local,a.path);
			await mkdir(dirname(f),{recursive: true});await copyFile(join(handoff,a.path),f);
			if(p==="rust")
			{await mkdir(join(stage,"dependencies"));await copyFile(join(dep,vendor.archive),join(stage,"dependencies",vendor.archive));}
			const caller=source(p),fixture={source: ()=>caller.toString(),success: "host-null-"+p,expectedChecks: checks,verifyInstalledPackage: verifyFinContainerEdgeArchiveClosure};
			if(p==="wit-wasi") fixture.wit=hostNullSystemsWitTypes;
			const result=await installCopiedConsumer({profile: p,consumer: stage,handoff: local,packages,environment: env,dependencies: vendor,fixture});
			assert.equal(result.checks,checks);assert.equal(result.consumerSha256,sha256(caller));
			const root=join(stage,p),pack=pkg.name+"-"+pkg.version+(p==="rust"?"":"-"+p);
			const receiptPath=p==="rust"?"lean-bridge/package-receipt.json":"lean-bridge-package.json";
			const receiptBytes=await readFile(join(root,pack,receiptPath));assert.equal(sha256(receiptBytes),data[p].inner);
			for(const n of ["consumer."+ext,...p==="rust"?["Cargo.toml",".cargo","dependencies","cargo-home"]:["tools"]])
				await rm(join(root,n),{recursive: true,force: true});
			await rename(root,moved);await rm(stage,{recursive: true});await assert.rejects(lstat(stage),{code: "ENOENT"});
			const closure=await verifyFinContainerEdgeFileClosure({installed: join(moved,pack),receiptPath,receiptBytes});
			assert.deepEqual(closure,{receiptSha256: data[p].inner,packageFileSetSha256: data[p].fileSet});
			const command=join(moved,p==="rust"?"target/debug/consumer":"consumer"),run=environment=>{
				const r=spawnSync(command,[],{cwd: moved,env: environment,encoding: "utf8",timeout: 90000,maxBuffer: 256*1024});
				assert.ifError(r.error);assert.equal(r.signal,null);assert.ok(Number.isInteger(r.status));
				return {code: r.status,stdout: r.stdout,stderr: r.stderr.replaceAll(tmp,"<application>")};
			};
			assert.equal(copiedCleanEnvironment.LD_LIBRARY_PATH,undefined);
			const unaided=run(copiedCleanEnvironment),expected={code: 0,stdout: "host-null-"+p+":"+checks+"\n",stderr: ""};
			if(unaided.code===0) assert.deepEqual(unaided,expected);
			const assisted=run({...copiedCleanEnvironment,LD_LIBRARY_PATH: join(moved,pack,p==="rust"?"lean-bridge/lib":"lib")});
			assert.deepEqual(assisted,expected);
			out[p]={caller: sha256(caller),archive: a.sha256,first: result.checks,...closure,program: basename(command),executable: sha256(await readFile(command)),unaided,assisted};
			console.log(p+" after relocation without a loader override: "+unaided.code);
		}
		finally
		{await rm(tmp,{recursive: true});}
	}
	return out;
}
