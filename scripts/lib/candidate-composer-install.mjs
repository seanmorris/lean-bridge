/** @file Install two independent public callers; verify weak, strict, relocated and private Composer closure. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
/**
 * Identify the PHP and Composer tools used for installation.
 *
 * @param env - Isolated environment for the downstream build.
 */
export const composerTools=async env=>{
	const php=await realpath(env.LEAN_BRIDGE_PHP),composer=await realpath(env.LEAN_BRIDGE_COMPOSER),read=(cmd,args)=>execFileSync(cmd,args,{encoding: "utf8",timeout: 30000}).trim();
	const version=read(php,["-n","-r","echo PHP_VERSION;"]),composerVersion=read(php,[composer,"--version","--no-ansi"]);
	assert.match(version,/^8\.3\./u);assert.match(composerVersion,/^Composer version 2\./u);return {version,composerVersion,php: sha256(await readFile(php)),composer: sha256(await readFile(composer))};
};
/**
 * Run both Composer clients against the prepared package.
 *
 * @param options - Composer package, isolated environment and caller programs.
 * @param options.profile - Selected host and toolchain profile.
 * @param options.load - Load a helper from the immutable product checkout.
 * @param options.pkg - Package record from the release receipt.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.environment - Environment for the isolated process.
 * @param options.source - Source of the downstream client.
 * @param options.bounds - Expected boundary cases for the public client.
 */
export const runComposerPair=async({profile,load,pkg,handoff,environment,source,bounds})=>{
	assert.equal(profile,"php-native");
	const {installFinContainerEdgePhp,runFinContainerEdgePhp,verifyFinContainerEdgePhpEnvironment}=await load("tests/helpers/fin-container-edge-php-closure.mjs");
	const [a]=pkg.artifacts;assert.equal(pkg.artifacts.length,1);const scratch=await mkdtemp(join(tmpdir(),"lb-direct-fin-composer-")),observations=[];
	try
	{
		for(const [id,bytes] of [["original",source],["boundary",bounds]])
		{
			const root=join(scratch,id),moved=join(scratch,id+"-relocated");await mkdir(root);await writeFile(join(root,"consumer.php"),bytes,{flag: "wx"});
			const {context}=await installFinContainerEdgePhp({root,archive: join(handoff,a.path),archiveSha256: a.sha256,command: environment.LEAN_BRIDGE_PHP,composer: environment.LEAN_BRIDGE_COMPOSER});
			const strict=strictFinPhp(bytes);assert.deepEqual(strict,await readFile(join(root,"strict.php")));
			const execute=async ctx=>{
				const outputs={};for(const mode of ["weak","strict"])
				{const r=await runFinContainerEdgePhp(ctx,mode);assert.equal(r.stderr,"");outputs[mode]=r.stdout;}return outputs;
			};
			const cold=await execute(context);await rename(root,moved);const next={...context,root: moved},relocated=await execute(next);
			const closure=await verifyFinContainerEdgePhpEnvironment(next);
			observations.push({id,source: sha256(bytes),strict: sha256(strict),cold,relocated,closure,tools: context.tools,feed: context.feedFiles});await rm(moved,{recursive: true});
		}
		return {archive: a.sha256,observations};
	}finally
	{await rm(scratch,{recursive: true});}
};
