/** @file Repeat the two advertised native install interfaces in a fresh compiler-only consumer. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,open,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {callbackSdkFailures} from "./candidate-callback-sdk-verdict.mjs";
import {deploymentFileHash} from "./candidate-deployment-digest.mjs";
import {requireOracleMoves} from "./repaired-native-oracle-deliveries.mjs";

/**
 * Install independently of the producer. On an older Linux system, a locally available
 * immutable Docker image can supply the consumer toolchain without mounting the author's checkout.
 *
 * @param suite - One authenticated C or C++ SDK.
 * @param row - Archive coordinates, original expected caller and results.
 * @param archive - Path to the exact prebuilt SDK tarball.
 * @param caller - Original public caller bytes.
 * @param selected - Library digests taken from the original package manifest.
 * @param oracleHeader - Original public client header for the Shop and Telemetry applications.
 * @param [units] - Named secondary source files for a multi-file stock application.
 * @param [privateClientPath] - Use a repeatable compiler source path in a fresh private tmpfs.
 */
export async function replayNativeCallbackInstall(suite,row,archive,caller,selected,oracleHeader=null,units,privateClientPath=false)
{
	assert.equal(await deploymentFileHash(archive),row.archive.sha256);
	assert.equal(Boolean(row.oracle),Boolean(oracleHeader));
	const dir=await mkdtemp(join(tmpdir(),"lb-stock-callback-")),image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
	const worker=new URL("../reinstall-callback-sdk.mjs",import.meta.url);
	const run=(cmd,args)=>execFileSync(cmd,args,{cwd: dir,encoding: "utf8",timeout: 300000,maxBuffer: 2<<20});
	try
	{
		if(privateClientPath)
		{
			const subtype=row.callbackSubtype===true&&suite==="callback-subtype";
			const oracle=oracleHeader&&["shop","telemetry"].some(library=>suite===library+"/"+row.profile);
			const values=row.valueSuite===suite&&["collections","compounds"].includes(suite);
			const site=row.siteSpec?.suite===suite&&typeof suite==="string";
			const recursive=row.recursiveSdk===true&&suite==="recursive-native-sdk";
			const application=suite==="native-functions"&&row.functionSources&&units;
			const fields=suite==="tariff-fields"&&row.tariffFields===true;
			const ownership=["ownership","owned-wit"].includes(suite)&&["full","result-only"].includes(row.ownership);
			const effect=["pulse","journal"].includes(suite)&&row.effectClient?.suite===suite;
			const unit=suite==="unit"&&row.unitCallback===true;
			const gauge=suite==="gauge-fields"&&row.gauge;
			assert.ok(image&&(subtype||oracle||values||site||recursive||application||fields||ownership||effect||unit||gauge));
		}
		await copyFile(archive,join(dir,"sdk.tar.gz"));await writeFile(join(dir,"caller"),caller,{flag: "wx"});
		if(units)
		{
			assert.ok(row.functionSources&&!oracleHeader);await mkdir(join(dir,"units"));
			for(const [name,b] of Object.entries(units))
			{assert.match(name,/^tariff-[a-z-]+\.(?:c|cpp)$/u);await writeFile(join(dir,"units",name),b,{flag: "wx"});}
		}
		if(oracleHeader)await writeFile(join(dir,"c-family.h"),oracleHeader,{flag: "wx"});
		await writeFile(join(dir,"row.json"),JSON.stringify(row),{flag: "wx"});let output;
		if(image)
		{
			assert.match(image,/^sha256:[a-f0-9]{64}$/u);await mkdir(join(dir,"lib"));await copyFile(worker,join(dir,"worker.mjs"));
			for(const file of ["candidate-callback-sdk-move.mjs","candidate-deployment-digest.mjs","native-value-loader-output.mjs"])await copyFile(new URL(file,import.meta.url),join(dir,"lib",file));
			if(row.siteSpec?.suite==="specializations")await copyFile(new URL("candidate-native-specialization-probes.mjs",import.meta.url),join(dir,"lib/candidate-native-specialization-probes.mjs"));
			run("tar",["-cf","payload.tar","sdk.tar.gz","caller","row.json","worker.mjs","lib",...oracleHeader?["c-family.h"]:[],...units?["units"]:[]]);
			const payload=await open(join(dir,"payload.tar"));
			try
			{
				const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;if(cpu!==undefined)assert.match(cpu,/^(?:0|[1-9]\d*)$/u);
				output=runCleanStockApplication("docker",["run","--rm","--pull=never","-i","--network=none","--read-only","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus="+cpu]:[],...privateClientPath?["--env","LB_PRIVATE_CLIENT_PATH=1"]:[],"--memory=1536m","--tmpfs","/tmp:rw,exec,size=768m","--workdir","/tmp","--entrypoint","/bin/sh",image,"-ec","tar -xf -; exec nice -n 15 timeout 240 node worker.mjs"],{cwd: dir,encoding: "utf8",timeout: 300000,stdio: [payload.fd,"pipe","pipe"],maxBuffer: 2<<20});
			}
			finally
			{await payload.close();}
		}
		else output=runCleanStockApplication(process.execPath,[fileURLToPath(worker)],{cwd: dir,timeout: 300000,maxBuffer: 2<<20});
		const trial=JSON.parse(output);assert.deepEqual(callbackSdkFailures(trial,row,suite),[]);
		if(oracleHeader)requireOracleMoves(suite,row,selected,trial);
		for(const stage of [trial.buildTree,...Object.values(trial.installed),...Object.values(trial.relocated)])assert.deepEqual(stage.selected,selected);
		return trial;
	}
	finally
	{
		await rm(dir,{recursive: true});
	}
}
