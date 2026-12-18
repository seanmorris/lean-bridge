/** @file Observe the immutable CLR test at its host-tool boundary, not inside its caller. */
import assert from "node:assert/strict";
import {copyFile,cp,lstat,mkdir,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {captureManagedHostFieldBuild} from "./repaired-managed-host-field-build.mjs";

const json=async p=>JSON.parse(await readFile(p)),missing=p=>assert.rejects(lstat(p),{code: "ENOENT"});
const save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
/**
 * Prepare a .NET host without an SDK.
 *
 * @param dotnet - Path to the .NET executable.
 * @param root - Root directory for this isolated replay.
 */
export async function sdkFreeDotnet(dotnet,root)
{
	const sdk=dirname(dotnet),versions={};await mkdir(root);
	await copyFile(dotnet,join(root,"dotnet"));
	for(const p of ["host/fxr","shared/Microsoft.NETCore.App"])
	{
		const hits=(await readdir(join(sdk,p))).filter(s=>/^8\.0\.\d+$/u.test(s));
		assert.equal(hits.length,1,p);versions[p]=hits[0];
		await cp(join(sdk,p,hits[0]),join(root,p,hits[0]),{recursive: true});
	}
	return versions;
}
/**
 * Record the compiler and runtime tools used by the CLR field trial.
 *
 * @param options - Tool hooks and paths for the CLR field trial.
 * @param options.run - Execute and record the requested command.
 * @param options.retain - Retain the observed artifacts for replay.
 * @param options.verify - Check the captured evidence against the release.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.trial - Selected application trial.
 * @param options.temporary - Temporary directory for the isolated application.
 * @param options.dotnet - Path to the .NET executable.
 * @param options.runtime - Runtime selected by the installed package.
 * @param options.repairPass - Selected pass of the repaired build.
 */
export function observeClrFieldTools({run,retain,verify,inputs,trial,temporary,dotnet,runtime,repairPass})
{
	const facts={},roots={};
	/**
	 * Capture the CLR field tool invocation before forwarding it to the runner.
	 *
	 * @param cmd - Executable requested by the original trial.
	 * @param args - Arguments passed to the executable.
	 * @param cwd - Trial working directory.
	 * @param env - Environment of the child process.
	 * @param rest - Additional runner options.
	 */
	return async function observed(cmd,args,cwd,env,...rest){
		const call=(command=cmd,arguments_=args,work=cwd,environment=env)=>run(command,arguments_,work,environment,...rest);
		if(cmd===process.execPath&&args[1]==="build")
		{
			const author=args[args.indexOf("--project")+1],out=args[args.indexOf("--output")+1],route=basename(author).replace(/-project$/u,"");
			assert.ok(["ordinary","reviewed"].includes(route));assert.equal(dirname(cwd),temporary);assert.match(basename(cwd),/^dotnet-host-record-[\w-]+$/u);
			assert.equal(author,join(cwd,route+"-project"));assert.equal(args[0],join(cwd,"author/node_modules/.bin/lean-bridge"));
			await missing(out);
			// The original invalid-review control must reach the real CLI and fail on its own.
			if(out===join(cwd,"reviewed-installed/no-release"))return call(cmd,[...args,"--no-cache"]);
			assert.equal(out,join(cwd,route+"-handoff"));assert.ok(!roots[route]);
			if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"public.binding-ir.json"))),inputs.reviewedInput);
			const reply=await call(cmd,[...args,"--no-cache"]);
			const dir=join(trial,route),handoff=join(dir,"handoff");await mkdir(dir);
			await retain(out,handoff);
			const {receipt,result}=await verify({receiptPath: join(handoff,"package-set-receipt.json")});
			assert.equal(receipt.source.treeSha256,inputs.history.default[route].tree);
			assert.equal(receipt.packages.length,1);const pkg=receipt.packages[0];
			assert.deepEqual([pkg.name,pkg.target,pkg.role,pkg.requires,pkg.runtimeDelivery],["Workshop.Host","nuget","component",[],"embedded"]);
			assert.equal(pkg.artifacts.length,1);assert.equal(pkg.artifacts[0].path,"archives/Workshop.Host.1.0.0.nupkg");
			roots[route]={parent: cwd,author,out,handoff};
			facts[route]={
				receipt: result.receiptSha256
				, archive: pkg.artifacts[0].sha256
				, archiveBytes: pkg.artifacts[0].bytes
				, tree: receipt.source.treeSha256
				, runtime: pkg.runtimeIdentity
				, binding: receipt.profiles[0].bindingIrSha256};
			if(repairPass)await save(join(dir,"compiler.json"),await captureManagedHostFieldBuild({reply,author,out,route,pass: repairPass,row: facts[route],inputs}));
			return reply;
		}
		if(cmd!==dotnet||args[0]==="--version")return call();
		const route=Object.keys(roots).find(k=>cwd===join(roots[k].parent,k+"-installed",args[0]==="restore"||args[0]==="build"?"src":"relocated"));
		assert.ok(route,"Unrecognized CLR consumer tool invocation");const {author,out,parent,handoff}=roots[route],f=facts[route];
		const stage=join(parent,route+"-installed"),cache=join(stage,"cache"),dir=join(trial,route);
		if(args[0]==="restore")
		{
			assert.equal(args[args.indexOf("--source")+1],join(out,"archives"));assert.equal(env.NUGET_PACKAGES,cache);await missing(cache);
			// Both paths belong to this trial's mkdtemp. Remove the producer before
			// restore and supply only the retained exact package to the original command.
			await rm(author,{recursive: true});await rm(out,{recursive: true});await missing(author);await missing(out);
			const restore=[...args];restore[restore.indexOf("--source")+1]=join(handoff,"archives");const reply=await call(cmd,restore);
			const installed=join(cache,"workshop.host/1.0.0");
			f.restored=sha256(await readFile(join(installed,"workshop.host.1.0.0.nupkg")));assert.equal(f.restored,f.archive);
			const inner=await json(join(installed,"lean-bridge/package-receipt.json"));
			assert.equal(inner.runtimeIdentity,f.runtime);assert.equal(inner.bindingIrSha256,f.binding);assert.equal(inner.sourceTreeSha256,f.tree);
			f.assemblies={};for(const p of Object.keys(inner.files).filter(p=>p.startsWith("lib/net8.0/")&&p.endsWith(".dll")))
			{
				const h=sha256(await readFile(join(installed,p)));assert.equal(h,inner.files[p].sha256);f.assemblies[basename(p)]=h;
			}
			assert.ok(Object.hasOwn(f.assemblies,inner.assembly+".dll"));f.native={};
			for(const p of Object.keys(inner.files).filter(p=>p.startsWith("runtimes/linux-x64/native/")&&p.endsWith(".so")))f.native[p]=inner.files[p].sha256;
			assert.ok(Object.keys(f.native).length>0);f.closedFeed=true;
			// The original test later removes both names. Neither regains any contents.
			await mkdir(author);await mkdir(out);return reply;
		}
		if(args[0]==="build")return call();
		assert.deepEqual(args,[join(cwd,"Client.dll")]);assert.equal(env.PATH,"/unavailable");
		for(const p of [join(stage,"src"),cache,author,out])await missing(p);
		const check=async root=>{
			for(const [p,h] of Object.entries({...f.assemblies,...f.native}))assert.equal(sha256(await readFile(join(root,p))),h,p);
			return sha256(await readFile(join(root,"Client.dll")));
		};
		f.client=await check(cwd);const first=await call();
		const moved=join(parent,route+"-second-move");await missing(moved);await rename(cwd,moved);await missing(cwd);
		assert.equal(await check(moved),f.client);
		const isolated={...env,PATH: "/unavailable",TMPDIR: moved,DOTNET_ROOT: runtime,DOTNET_MULTILEVEL_LOOKUP: "0"},host=join(runtime,"dotnet");
		assert.equal(await call(host,["--list-sdks"],moved,isolated),"");f.observed=await call(host,[join(moved,"Client.dll")],moved,isolated);
		assert.equal(f.observed,first);assert.equal(await check(moved),f.client);f.sdkFree=true;f.secondMove=true;
		await save(join(dir,"installed.json"),f);return first;
	};
}
