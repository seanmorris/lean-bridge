/** @file Run the original Python, Ruby and Rust applications and their bounded edge probes offline. */
import assert from "node:assert/strict";
import {chmod,copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,rmdir,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {finBoundaryOutput,finLanguages} from "./candidate-language-fin.mjs";

/**
 * Install an exact archive with no author in scope, then relocate the resulting deployment.
 *
 * @param options - Candidate-owned helpers, authenticated handoff, source blobs and selected tools.
 */
export async function runLanguageFinClient(options)
{
	const {profile,load,handoff,pkg,source,bounds,env,python,deps}=options,{ext}=finLanguages[profile],[file]=pkg.artifacts;
	const policy=options.policy??{success: "callback-fin-language-ok",checks: finLanguages[profile].checks,boundary: finBoundaryOutput,module: "lean_reviewedcallbacks"};
	const named=options.requestName;if(named)assert.equal(pkg.name,named);
	const check=(original,boundary)=>{
		assert.deepEqual([original.stderr,boundary.stderr,boundary.stdout],["","",policy.boundary]);
		if(policy.parseResult)policy.parseResult(original.stdout);else assert.equal(original.stdout,policy.success+":"+policy.checks+"\n");
		return [original.stdout,boundary.stdout];
	};
	assert.equal(pkg.artifacts.length,1);const root=await mkdtemp(join(tmpdir(),"lb-fin-language-")),original=join(root,"install"),moved=join(root,"relocated");
	const observations=[],extra={};try
	{
		if(profile==="rust")
		{
			if(named)
			{
				const {namedCheckedCargo}=await import("./successor-portable-checked-cargo.mjs");
				return await namedCheckedCargo({root,handoff,pkg,source,bounds,env,deps,check,checkInstalledRust: policy.checkInstalledRust,nestedSelection: policy.nestedSelection,runInstalled: options.runInstalled});
			}
			const {installCopiedConsumer,runCopied,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
			await mkdir(join(original,"dependencies"),{recursive: true});
			await copyFile(deps.path,join(original,"dependencies",deps.record.archive));
			const got=await installCopiedConsumer({profile,consumer: original,handoff,packages: [pkg],environment: env,dependencies: deps.record,fixture: {source: ()=>source.toString(),success: policy.success,expectedChecks: policy.checks,...policy.installParseResult?{parseResult: policy.installParseResult}:{}}});
			assert.equal(got.consumerSha256,sha256(source));assert.ok(got.offlineInstall && got.compilerFreePath);
			const app=join(original,"rust");await mkdir(join(app,"src/bin"),{recursive: true});await writeFile(join(app,"src/bin/bounds.rs"),bounds,{flag: "wx"});
			const lock=sha256(await readFile(join(app,"Cargo.lock")));
			await runCopied(env.LEAN_BRIDGE_CARGO,["build","--offline","--locked","--bin","bounds"],app,{...copiedCleanEnvironment,PATH: "/usr/bin:/bin",RUSTC: env.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(app,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"});
			if(policy.checkInstalledRust)extra.probes=await policy.checkInstalledRust(app,env,copiedCleanEnvironment);
			assert.equal(sha256(await readFile(join(app,"Cargo.lock"))),lock);
			const bin=join(root,"bin");await mkdir(bin);const digest={};
			for(const n of ["consumer","bounds"])
			{const p=join(bin,n);await copyFile(join(app,"target/debug",n),p);await chmod(p,0o755);digest[n]=sha256(await readFile(p));}
			await rm(original,{recursive: true});assert.deepEqual(await readdir(root),["bin"]);
			for(const relocated of [false,true])
			{
				if(relocated) await rename(bin,moved);
				const loc=relocated?moved:bin,run=n=>runCopied(join(loc,n),[],loc,{...copiedCleanEnvironment,CARGO_HOME: "/unavailable",RUSTC: "/unavailable"});
				observations.push({relocated,outputs: check(await run("consumer"),await run("bounds"))});
			}
			Object.assign(extra,{lock,executables: digest,registry: deps.record.sha256,sourceRemoved: true});
		}
		else
		{
			await mkdir(original);const feed=named?join(root,"feed"):root;if(named)await mkdir(feed);
			const archive=join(feed,basename(file.path));await copyFile(join(handoff,file.path),archive);
			for(const [name,b] of [["original",source],["bounds",bounds]]) await writeFile(join(original,name+"."+ext),b,{flag: "wx"});
			const support=Object.entries(policy.support??{});for(const [n,b] of support)
			{
				const allowed=[profile+"-values",...named==="tariff-quotes"?["application","tickets","observer"]:[]].map(k=>k+"."+ext);
				assert.ok(allowed.includes(n));await writeFile(join(original,n),b,{flag: "wx"});
			}
			if(support.length)extra.support=Object.fromEntries(support.map(([n,b])=>[n,sha256(b)]));
			let execute;
			if(profile==="python")
			{
				if(policy.resolvePython)
				{
					const {installPythonWheel}=await load("tests/helpers/python-wheel-install.mjs"),{verifyNativeFiles}=await load("src/build/native-artifacts.mjs"),{copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs");
					const install=named?(await import("../../tests/helpers/python-wheel-install.mjs")).installPythonWheel:installPythonWheel;
					const resolved=await install({root: original,archive,python,requestName: named});assert.equal(resolved.resolvedOffline,true);
					const imported=await runCopied(resolved.command,["-I","-B","-c","import "+policy.module+" as m; print(m.__file__)"],original,copiedCleanEnvironment);assert.equal(imported.stderr,"");const moduleFile=imported.stdout.trim();
					assert.ok(moduleFile.startsWith(join(original,"venv/lib/")));const site=dirname(dirname(moduleFile)),raw=await readFile(join(site,policy.module,"lean_bridge/package-receipt.json"));
					await verifyNativeFiles(site,JSON.parse(raw).files);assert.equal(sha256(await readFile(archive)),file.sha256);
					Object.assign(extra,{interpreter: sha256(await readFile(python)),version: resolved.python,inner: sha256(raw),dependency: resolved.dependency,requires: resolved.requires,resolvedOffline: true});
					if(named)extra.resolution=resolved.resolution;
					execute=(loc,n)=>runCopied(join(loc,"venv/bin/python"),["-I","-B",n+".py",...n==="original"?policy.originalArgs??[]:[]],loc,copiedCleanEnvironment);
				}
				else
				{
					const {installFinContainerEdgePython,runFinContainerEdgePython}=await load("tests/helpers/fin-container-edge-python-closure.mjs");
					const {context}=await installFinContainerEdgePython({baseCommand: await realpath(python),root: original,archive,archiveSha256: file.sha256,receiptPath: policy.module+"/lean_bridge/package-receipt.json"});
					execute=(loc,n)=>runFinContainerEdgePython({...context,venv: join(loc,"venv")},[n+".py"],loc);
					Object.assign(extra,{version: context.python,interpreter: context.interpreter.sha256,inner: context.receiptSha256,baseline: context.baselineSha256});
				}
			}
			else
			{
				assert.equal(profile,"ruby");const {installFinContainerEdgeRuby,runFinContainerEdgeRuby}=await load("tests/helpers/fin-container-edge-ruby-closure.mjs");
				const install=named?(await import("../../tests/helpers/fin-container-edge-ruby-closure.mjs")).installFinContainerEdgeRuby:installFinContainerEdgeRuby;
				const resolver=named?(await import("./successor-scripting-null-install.mjs")).installNamedReleaseGem.bind(null,named):null;
				const {context,resolution}=await install({command: env.LEAN_BRIDGE_RUBY,gemCommand: env.LEAN_BRIDGE_GEM,root: original,archive,archiveSha256: file.sha256,installByName: resolver});
				if(named)extra.resolution=resolution;
				execute=(loc,n)=>runFinContainerEdgeRuby({...context,gems: join(loc,"gems")},[n+".rb",...n==="original"?policy.originalArgs??[]:[]],loc);
				extra.interpreter=sha256(await readFile(env.LEAN_BRIDGE_RUBY));
			}
			await unlink(archive);if(named)await rmdir(feed);
			for(const relocated of [false,true])
			{
				if(relocated) await rename(original,moved);const loc=relocated?moved:original;
				for(const [n,b] of support)assert.deepEqual(await readFile(join(loc,n)),b);
				for(const [n,b] of [["original",source],["bounds",bounds]]) assert.deepEqual(await readFile(join(loc,n+"."+ext)),b);
				observations.push({relocated,outputs: check(await execute(loc,"original"),await execute(loc,"bounds"))});
			}
		}
		return {archive: file.sha256,source: sha256(source),bounds: sha256(bounds),observations,...extra};
	}
	finally
	{await rm(root,{recursive: true});}
}
