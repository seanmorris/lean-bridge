/** @file Transfer an exact CPAN handoff to an offline stock Linux consumer, without a checkout or Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {closeSync,mkdtempSync,openSync,readFileSync,realpathSync,rmSync,statfsSync} from "node:fs";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {dirname,isAbsolute,join,relative,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {perlTariffClientPins} from "./candidate-perl-tariff.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
const repo=fileURLToPath(new URL("../../",import.meta.url));
const worker=join(repo,"scripts/reinstall-perl-tariff-host.mjs");
// Both the verifier and product-side trace routines run in the consumer VM. Send their module
// imports, not entire repositories, package build directories, authored Lean sources or credentials.
/**
 * Collect the consumer modules and their relative dependencies.
 *
 * @param root - Root directory for this isolated replay.
 * @param starts - Entry modules whose relative dependencies must be included.
 */
export function cpanConsumerModules(root,starts)
{
	const {preProcessFile}=createRequire(import.meta.url)("typescript");
	const files=new Set(),pending=[...starts];while(pending.length)
	{
		const file=resolve(root,pending.pop());if(files.has(file))continue;
		const key=relative(root,file);assert.ok(!key.startsWith("..")&&!isAbsolute(key)&&/\.(?:mjs|json)$/u.test(file));files.add(file);
		if(file.endsWith(".json"))continue;
		const source=readFileSync(file,"utf8");
		for(const {fileName} of preProcessFile(source,true,true).importedFiles)
			if(fileName.startsWith(".")&&/\.(?:mjs|json)$/u.test(fileName))pending.push(resolve(dirname(file),fileName));
	}
	return [...files];
}
/**
 * The daemon need not share the workstation filesystem. Only an authenticated SDK, the selected host
 * interpreter, downstream calls and their checking code enter the container. Application processes run unprivileged.
 *
 * @param args - Real product fixture root, handoff, ABI, delivery mode, four Perl prefixes and receipt digest.
 * @param image - Immutable local glibc-compatible image with node, gcc, make, tar and setpriv.
 */
export function runTariffContainer(args,image)
{
	const [cwd,hand,config,mode,bins,receipt]=args;
	assert.match(image,/^sha256:[a-f0-9]{64}$/u);assert.match(receipt,/^[a-f0-9]{64}$/u);
	assert.ok(perlProofConfigs.includes(config)&&perlProofModes.includes(mode));
	const inputs=JSON.parse(readFileSync(join(hand,"package-set-receipt.json")));assert.equal(inputs.packages.length,2);
	const dist=inputs.packages.flatMap(p=>p.artifacts.map(a=>{assert.match(a.path,/^archives\/[A-Za-z0-9.-]+\.tar\.gz$/u);return join(hand,a.path);}));
	const files=[
		...cpanConsumerModules(repo,[worker])
		, ...cpanConsumerModules(cwd,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"])

		, ...Object.keys(perlTariffClientPins).map(n=>join(cwd,"tests/fixtures/structured-types",n))
		, join(hand,"package-set-receipt.json")
		, join(hand,"package-set-receipt.json.sha256")
		, ...dist
		, join(bins,config)
		, "/usr/bin/cpanm"
		, "/usr/share/perl5"];
	return runOfflineCpanConsumer(worker,args,files,image);
}
/**
 * Run the CPAN installer without a network connection.
 *
 * @param worker - Path to the downstream installer script.
 * @param args - Command-line arguments for the replay.
 * @param files - Files supplied to the downstream application.
 * @param image - Pinned container image for the client.
 */
export function runOfflineCpanConsumer(worker,args,files,image)
{
	return runOfflineLinuxConsumer(worker,args,files,image,384);
}
/**
 * One unprivileged application, one CPU, no network, credentials, author checkout or daemon bind mounts.
 *
 * @param worker - Path to the downstream installer script.
 * @param args - Command-line arguments for the replay.
 * @param files - Files supplied to the downstream application.
 * @param image - Pinned container image for the client.
 * @param scratchMiB - Size limit for container scratch space in MiB.
 */
export function runOfflineLinuxConsumer(worker,args,files,image,scratchMiB)
{
	assert.match(image,/^sha256:[a-f0-9]{64}$/u);
	for(const f of files)assert.ok(isAbsolute(f)&&!f.includes("\n")&&!f.includes("/../"));
	assert.ok(Number.isSafeInteger(scratchMiB)&&scratchMiB>=384);const free=statfsSync(tmpdir());
	assert.ok(free.bavail*free.bsize>scratchMiB*1024**2,"Insufficient scratch space for one clean installation");
	const scratch=mkdtempSync(join(tmpdir(),"lb-install-transport-"));
	try
	{
		const path=join(scratch,"consumer.tar");
		execFileSync("tar",["-cf",path,"-C","/","--",...new Set(files.map(f=>f.slice(1)))]);
		const fd=openSync(path,"r");try
		{
			const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;
			if(cpu!==undefined)assert.match(cpu,/^(?:0|[1-9]\d*)$/u);
			const argv=["run","--rm","--pull=never","-i","--network=none","--security-opt=no-new-privileges","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus="+cpu]:[],"--memory=1536m","--entrypoint","/bin/sh",image,"-ec",'tar --no-same-owner -xf - -C /; cd /tmp; exec setpriv --reuid=65534 --regid=65534 --clear-groups nice -n 15 node "$@"',"cpan-client",worker,...args];
			return JSON.parse(runCleanStockApplication("docker",argv,{stdio: [fd,"pipe","pipe"],timeout: 480000,maxBuffer: 2<<20}));
		}
		finally
		{closeSync(fd);}
	}
	finally
	{rmSync(realpathSync(scratch),{recursive: true});}
}
