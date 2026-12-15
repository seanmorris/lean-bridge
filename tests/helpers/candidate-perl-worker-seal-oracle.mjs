/** @file Exercise the frozen Perl installer itself, without compiling or loading an XS extension. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {perlWorkerSealedEntry} from "../../scripts/lib/candidate-perl-worker-seal.mjs";
/**
 * Check the sealed Perl worker entry against the original installer.
 *
 * @param options - Original distribution and seal implementation.
 * @param options.manifest - Published module manifest.
 * @param options.loader - Perl module source.
 * @param options.installer - Distribution build script.
 * @param options.platform - Runtime platform module source.
 * @param options.seal - Entry sealing function under test.
 */
export async function checkPerlWorkerSealOracle({manifest,loader,installer,platform,seal=perlWorkerSealedEntry})
{
	const root=await mkdtemp(join(tmpdir(),"lb-worker-seal-")),rel=manifest.module.replaceAll("::","/"),path="lib/"+rel+".pm";
	try
	{
		await mkdir(join(root,"inc/LeanBridge/Runtime"),{recursive: true});await mkdir(join(root,"lib",rel),{recursive: true});
		await writeFile(join(root,"inc/LeanBridge/Runtime/Platform.pm"),platform);await writeFile(join(root,"LeanBridgeBuild.pm"),installer);
		await writeFile(join(root,path),loader);await writeFile(join(root,"lib",rel,"install-receipt.json"),"{}");
		const field=manifest.syncIO?"syncIO":"hostImports";
		const code='my ($rel,$xs,$field)=@ARGV; my $file=LeanBridgeBuild::seal_owned_loader({$field=>1,files=>{}},$rel,{outputSha256=>$xs}); die unless $file eq "_owned-install/lib/$rel.pm";';
		for(const v of manifest.prebuilt)
		{
			const xs=manifest.files[v.path],entry=seal(manifest,loader,xs);
			execFileSync("/usr/bin/perl",["-I.","-MLeanBridgeBuild","-e",code,rel,xs,field],{cwd: root,env: {PATH: "/unavailable"},timeout: 10000});
			const installed=await readFile(join(root,"_owned-install",path));assert.equal(sha256(installed),entry.sha256);
			assert.deepEqual(await readFile(join(root,path)),loader);assert.notEqual(entry.sha256,entry.sourceSha256);
		}
	}finally
	{await rm(root,{recursive: true});}
}
