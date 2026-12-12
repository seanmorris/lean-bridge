/** @file Exercise the original nested-record consumers and compare concrete projection rows across languages. */
import assert from "node:assert/strict";
import {chmod,copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {runLanguageFinClient} from "./candidate-language-fin-clients.mjs";
import {checkNamedNestedRustApi} from "./repaired-nested-rust-probe.mjs";

export const nestedValuesOutput=[0n,(1n<<130n)+7n].map(n=>[n,0,n+1n,0,n+2n].join(",")+"\n").join("");
/**
 * Resolve just the public nested-record component from a closed registry, then invoke the unchanged
 * client and the wide-value probe before and after moving the application.
 *
 * @param options - Selected package, native toolchain, original clients, author route and API mode.
 */
export async function runNamedNestedClient(options)
{
	const {profile,load,mode,route}=options,label=profile[0].toUpperCase()+profile.slice(1);
	const fixture=await load("tests/helpers/nested-checked-record-"+profile+"-fixture.mjs");
	const policy={
		module: "lean_nestedcheckedrecords",resolvePython: true
		, boundary: nestedValuesOutput
		, parseResult: out=>fixture["parseNestedCheckedRecord"+label+"Result"](out,mode)
		, ...profile==="rust"?{nestedSelection: {mode,route},checkInstalledRust: (app,env,_clean,ce)=>checkNamedNestedRustApi(app,env.LEAN_BRIDGE_CARGO,ce,mode)}:{originalArgs: fixture["nestedCheckedRecord"+label+"CallerArgs"](route,mode)}};
	return runLanguageFinClient({...options,requestName: "nestedcheckedrecords",policy});
}
/**
 * Retain observations from the installed public API, not a locally recomputed projection.
 *
 * @param options - Isolated host toolchain, public sources, retained packages and original author selection.
 */
export async function runNestedPortableClient(options)
{
	const {profile,load,mode,route,source,bounds,env,handoff,pkg,deps,dir,model}=options;
	const label=profile[0].toUpperCase()+profile.slice(1),fixture=await load("tests/helpers/nested-checked-record-"+profile+"-fixture.mjs");
	const parse=stdout=>fixture["parseNestedCheckedRecord"+label+"Result"](stdout,mode);
	if(profile!=="rust")
	{
		if(options.repair)return runNamedNestedClient(options);
		const policy={module: "lean_nestedcheckedrecords",resolvePython: true,boundary: nestedValuesOutput,parseResult: parse,originalArgs: fixture["nestedCheckedRecord"+label+"CallerArgs"](route,mode)};
		return runLanguageFinClient({...options,policy});
	}
	const {installNestedCheckedRecordRust,nestedCheckedRecordRustCargoArguments}=await load("tests/helpers/nested-checked-record-rust-install.mjs"),{runCopied,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
	const root=await mkdtemp(join(tmpdir(),"nested-installed-rust-")),app=join(root,"app"),retained=join(dir,"rust-controls");
	await mkdir(retained);const original=join(root,"binaries"),moved=join(root,"relocated"),names=["nested-consumer","values"];
	try
	{
		const record=await installNestedCheckedRecordRust({root: app,handoff,dependencyHandoff: dirname(deps.path),pkg,dependencies: deps.record,environment: env,model,floor: "2.38",caller: source.toString(),mode,route,output: retained,maxLoad: 8});
		assert.ok(record.offline && record.emptyCargoHome && record.linkOnly);
		const compile=JSON.parse(await readFile(join(retained,"consumer-environment.json")));assert.equal(compile.CARGO_NET_OFFLINE,"true");assert.equal(compile.RUSTC,await realpath(env.LEAN_BRIDGE_RUSTC));
		await writeFile(join(app,"src/bin/values.rs"),bounds,{flag: "wx"});const lock=sha256(await readFile(join(app,"Cargo.lock")));
		await runCopied(env.LEAN_BRIDGE_CARGO,["build",...nestedCheckedRecordRustCargoArguments(mode,route),"--bin","values"],app,compile);
		assert.equal(sha256(await readFile(join(app,"Cargo.lock"))),lock);const executables={};await mkdir(original);
		for(const n of names)
		{
			const target=join(original,n);await copyFile(join(app,dirname(record.executable),n),target);await chmod(target,0o755);executables[n]=sha256(await readFile(target));
		}
		assert.equal(executables["nested-consumer"],record.executableSha256);await rm(app,{recursive: true});await assert.rejects(stat(app),{code: "ENOENT"});
		const observations=[];for(const relocated of [false,true])
		{
			const loc=relocated?moved:original;if(relocated)await rename(original,moved);const outputs=[];
			for(const n of names)
			{
				const run=await runCopied(join(loc,n),[],loc,{...copiedCleanEnvironment,CARGO_HOME: "/unavailable",RUSTC: "/unavailable"});
				assert.equal(run.stderr,"");outputs.push(run.stdout);
			}
			parse(outputs[0]);assert.equal(outputs[1],nestedValuesOutput);observations.push({relocated,outputs});
		}
		const result={archive: pkg.artifacts[0].sha256,source: sha256(source),bounds: sha256(bounds),registry: deps.record.sha256,controls: sha256(canonicalJson(record)),lock,executables,observations,sourceRemoved: true};
		if(options.repair)
		{result.named=await runNamedNestedClient(options);assert.deepEqual(result.named.observations,observations);}
		return result;
	}
	finally
	{await rm(root,{recursive: true});}
}
