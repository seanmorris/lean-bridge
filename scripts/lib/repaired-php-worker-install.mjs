/** @file Reinstall an authenticated native PHP worker package by Composer coordinate and run the original application offline. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {brickMathRepository} from "../../tests/helpers/brick-math.mjs";
import {schedulerPackages,schedulerRepositories} from "../../tests/helpers/php-task-feed.mjs";
import {phpWorkerObservation} from "./candidate-php-worker-contract.mjs";
import {runStockComposer} from "./repaired-composer-install.mjs";
export const phpWorkerImage="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
const name="lean-bridge/workshop",version="1.0.0",callerPin="c89e0f18bbcf5919b2f2b93c42b647eff448aa2f213a67b779da957832396f8d";
/**
 * Validate installed PHP worker dependencies and results.
 *
 * @param r - Installation evidence for the selected release.
 * @param p - Record of the repaired package build.
 * @param original - Original input or control for this comparison.
 */
export function checkInstalledPhpWorker(r,p,original)
{
	const x=r.result;assert.deepEqual([r.image,r.archive,r.caller,r.receipt],[phpWorkerImage,p.archive.sha256,callerPin,p.receipt]);
	assert.deepEqual(x.direct,{[name]: version});assert.deepEqual(x.resolved,{[name]: version,"brick/math": "1.0.0","amphp/amp": "v3.1.3","revolt/event-loop": "v1.1.0"});
	assert.deepEqual(x.php,original.php);assert.match(r.inner,/^[0-9a-f]{64}$/u);
	assert.deepEqual([x.phpSha256,x.composerSha256],["b64619982b3acf737cac1db606aab2ca1b6779b6f341f94eea8450597dcd1291","5cf51f9912671912136317d889df7a5b8219f2a77f2b311b9a100989106847e2"]);
	assert.deepEqual(r.scheduler,schedulerPackages.map(([name,version,sha256])=>({name,version,sha256})));
	const observation={result: phpWorkerObservation(original),libraries: p.libraries,api: p.hashes["src/Api.php"],receipt: r.inner};
	assert.deepEqual(x.observations,{installed: observation,relocated: observation});
}
/**
 * Reinstall the PHP worker and exercise its downstream caller.
 *
 * @param archive - Verified release archive and public members.
 * @param caller - Downstream worker application to install.
 * @param p - Record of the repaired package build.
 * @param original - Original input or control for this comparison.
 * @param cache - Local Composer cache for offline installation.
 */
export async function reinstallPhpWorker(archive,caller,p,original,cache)
{
	assert.equal(sha256(caller),callerPin);const dir=await mkdtemp(join(tmpdir(),"php-worker-consumer-"));
	try
	{
		const {package: brick}=await brickMathRepository(dir);delete brick.dist;await copyFile(join(dir,"brick-math-1.0.0.zip"),join(dir,"brick.zip"));
		await copyFile(archive,join(dir,"component.zip"),constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);await writeFile(join(dir,"client.php"),caller,{flag: "wx"});
		const inner=sha256(execFileSync("unzip",["-p",archive,"lean-bridge/package-receipt.json"])),scheduler=[],repos=await schedulerRepositories(cache);
		for(const [i,{package: pkg}] of repos.entries())
		{
			const [name,version,digest]=schedulerPackages[i],{dist,...meta}=pkg;assert.deepEqual([meta.name,meta.version],[name,version]);
			const path=fileURLToPath(dist.url),file="scheduler-"+i+".zip";assert.equal(sha256(await readFile(path)),digest);
			await copyFile(path,join(dir,file));scheduler.push({package: meta,file,sha256: digest});
		}
		const input={application: "workers",name,version,archive: p.archive.sha256,inner,brick,brickSha256: sha256(await readFile(join(dir,"brick.zip"))),caller: callerPin,libraries: p.libraries,scheduler};
		await writeFile(join(dir,"input.json"),canonicalJson(input),{flag: "wx"});
		const result=await runStockComposer(dir,["component.zip","brick.zip","client.php",...scheduler.map(s=>s.file)],phpWorkerImage);
		const r={image: phpWorkerImage,archive: p.archive.sha256,receipt: p.receipt,inner,caller: callerPin,scheduler: scheduler.map(s=>({name: s.package.name,version: s.package.version,sha256: s.sha256})),result};
		checkInstalledPhpWorker(r,p,original);return r;
	}finally
	{await rm(dir,{recursive: true});}
}
