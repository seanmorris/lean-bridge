/** @file Execute a real installed package twice, before and after relocation, with no author tools. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";

const sum=async path=>sha256(await readFile(path));
/**
 * Reinstall from the exact first pass outside the publisher. Run the candidate's
 * original JS and emitted TS again after moving the entire offline installation.
 *
 * @param handoff - Exact verified package set.
 * @param report - The original observations for those packages.
 * @param cwd - Pinned candidate checkout, with the locked downstream TypeScript tools.
 * @param toolchain - Original compiler digest.
 * @param files - Trusted suite's candidate-relative client paths.
 * @param threaded - Start the original file entry point so pthread workers do not inherit eval-mode flags.
 * @param resolveSource - Locate an authenticated caller supplied by the candidate or by a separately pinned verifier.
 * @param installByName - Optional closed-feed installation; the application requests only the named component.
 */
export async function replayFiveConsumers(handoff,report,cwd,toolchain,files,threaded=false,resolveSource=p=>join(cwd,"tests/fixtures",p),installByName)
{
	const {receipt: {packages},result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,report.receiptSha256);
	const req=createRequire(join(cwd,"package.json")),ts=req.resolve("typescript/bin/tsc");
	assert.equal(await sum(req.resolve("typescript/lib/_tsc.js")),toolchain.compiler);assert.equal(req("typescript/package.json").version,toolchain.typescript);
	const scratch=await mkdtemp(join(tmpdir(),"lb-five-replay-")),app=join(scratch,"installed"),moved=join(scratch,"relocated");
	try
	{
		await mkdir(app);let resolved;
		if(installByName)
		{
			const component=packages.find(p=>p.role==="component");resolved=await installByName(app,handoff,component.name);
			assert.deepEqual(resolved.direct,{[component.name]: component.version});
		}
		else
		{
			await writeFile(join(app,"package.json"),'{"private":true,"type":"module"}');
			execFileSync("npm",["install","--offline","--ignore-scripts","--no-fund","--no-audit","--cache",join(scratch,"empty-cache"),...packages.map(p=>join(handoff,p.artifacts[0].path))],{cwd: app,env: {...process.env,npm_config_offline: "true"}});
		}
		for(const [name,path] of Object.entries(files)) if(!["page.mjs","worker.mjs"].includes(name))
		{
			const src=resolveSource(path);assert.equal(await sum(src),report.sourceHashes[name],name);
			await copyFile(src,join(app,name));
		}
		await writeFile(join(app,"tsconfig.json"),JSON.stringify({files: ["typed.mts"],compilerOptions: {strict: true,module: "NodeNext",target: "ES2022",types: [],lib: ["ES2024","DOM"]}}));
		const env={PATH: "/no-author-tools",LANG: "C.UTF-8",TMPDIR: scratch};
		const run=(path,...args)=>runCleanStockApplication(process.execPath,args,{cwd: path,env,maxBuffer: 1<<20});
		execFileSync(process.execPath,[ts,"-p","tsconfig.json"],{cwd: app,env});const emitted=await sum(join(app,"typed.mjs"));
		const call=path=>{const node=JSON.parse(threaded?run(path,"object-node.mjs"):run(path,"--input-type=module","-e",'import {exercise} from "./calls.mjs"; console.log(JSON.stringify(exercise(false)))'));
			const typed=JSON.parse(run(path,"typed.mjs"));assert.deepEqual([node,typed],[report.node,report.typescript]);return {node,typed};};
		const installed=call(app);await rename(app,moved);assert.deepEqual(call(moved),installed);
		return {emitted,relocated: true,...installed,...installByName?{resolved}:{}};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
