/** @file Observe offline Maven resolution and preserve only the classes and JARs the public callers used. */
import assert from "node:assert/strict";
import {execFile,execFileSync} from "node:child_process";
import {copyFile,cp,lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {basename,delimiter,dirname,join,relative} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {componentPath} from "./candidate-jvm-host-field-archive.mjs";

const missing=p=>assert.rejects(lstat(p),{code: "ENOENT"});
const execute=promisify(execFile);
const save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const files=async root=>Object.fromEntries(await Promise.all((await nativeArtifactPaths(root)).map(async k=>[k,sha256(await readFile(join(root,k)))])));
import {captureManagedHostFieldBuild} from "./repaired-managed-host-field-build.mjs";
/**
 * Record JVM compiler and deployment observations for a field trial.
 *
 * @param options - JVM tool hooks and deployment paths.
 * @param options.run - Execute and record the requested command.
 * @param options.retain - Retain the observed artifacts for replay.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.trial - Selected application trial.
 * @param options.temporary - Temporary directory for the isolated application.
 * @param options.deployment - Deployment settings for the downstream application.
 * @param options.repairPass - Selected pass of the repaired build.
 */
export function observeJvmFieldTools({run,retain,inputs,trial,temporary,deployment,repairPass})
{
	const roots=new Map();
	return async (cmd,args,cwd,env,...rest)=>{
		const call=(argv=args)=>run(cmd,argv,cwd,env,...rest);
		if(cmd===process.execPath&&args[1]==="build")
		{
			const project=args[args.indexOf("--project")+1],out=args[args.indexOf("--output")+1],stage=dirname(project),route=basename(stage);
			assert.equal(dirname(cwd),temporary);assert.match(basename(cwd),/^jvm-host-record-[\w-]+$/u);assert.equal(dirname(stage),cwd);
			assert.ok(["ordinary","reviewed"].includes(route));assert.equal(project,join(stage,"project"));assert.equal(args[0],join(cwd,"author/node_modules/.bin/lean-bridge"));
			await missing(out);if(out===join(stage,"refused"))
			{assert.equal(route,"reviewed");return call([...args,"--no-cache"]);}
			assert.equal(out,join(stage,"handoff"));assert.ok(!roots.has(stage));
			if(route==="reviewed")assert.equal(sha256(await readFile(join(project,"records.binding-ir.json"))),inputs.reviewedInput);
			const reply=await call([...args,"--no-cache"]);const dir=join(trial,route),handoff=join(dir,"handoff");await mkdir(dir);
			const {receipt,receiptSha256}=await retain(out,handoff);assert.equal(receipt.source.treeSha256,inputs.history.default[route].tree);
			if(repairPass)
			{
				const [p]=receipt.packages,[profile]=receipt.profiles;
				const row={tree: receipt.source.treeSha256,runtime: p.runtimeIdentity,binding: profile.bindingIrSha256,receipt: receiptSha256,artifacts: p.artifacts};
				await save(join(dir,"compiler.json"),await captureManagedHostFieldBuild({target: "maven",reply,author: project,out,route,pass: repairPass,row,inputs}));
			}
			roots.set(stage,{route,project,out,handoff,rejections: [],receipt});return reply;
		}
		const ctx=roots.get(cwd);assert.ok(ctx,"unexpected original field-caller command");const {route,project,out,receipt}=ctx;
		const repo=join(cwd,"repo"),installed=join(cwd,"installed"),classes=join(cwd,"classes");
		const [jar,pom]=receipt.packages[0].artifacts;
		if(cmd===env.LEAN_BRIDGE_MAVEN)
		{
			assert.ok(args.includes("--offline")&&args.includes("-Dmaven.repo.local="+repo));
			if(args.includes("org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file"))
			{
				assert.ok(args.includes("-Dfile="+join(out,jar.path))&&args.includes("-DpomFile="+join(out,pom.path)));
				await missing(join(repo,"org/leanbridge/workshop"));
				// These are the two validated trial-owned paths above. Replace the producer
				// with just the closed, verified package set before Maven opens the feed.
				await rm(project,{recursive: true});await rm(out,{recursive: true});await missing(project);await missing(out);
				await cp(ctx.handoff,out,{recursive: true});const reply=await call();await mkdir(project);return reply;
			}
			assert.ok(args.includes("org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath"));
			const reply=await call(),selected=(await readFile(join(cwd,"paths"),"utf8")).trim().split(delimiter);
			const paths=selected.map(p=>relative(repo,p));
			assert.deepEqual(paths.toSorted(),[componentPath+".jar",...Object.keys(callbackJvmLibraries)].sort());
			const deploymentHashes=Object.fromEntries(await Promise.all(paths.map(async (p,i)=>[p,sha256(await readFile(selected[i]))])));
			assert.deepEqual(deploymentHashes,{[componentPath+".jar"]: jar.sha256,...callbackJvmLibraries});
			ctx.resolvedPom=sha256(await readFile(join(repo,componentPath+".pom")));assert.equal(ctx.resolvedPom,pom.sha256);
			ctx.paths=paths;ctx.closure=deploymentHashes;return reply;
		}
		assert.ok(ctx.paths);await missing(out);await missing(project);await missing(repo);
		const kt=cmd===env.LEAN_BRIDGE_JAVA;assert.ok(kt||cmd===env.LEAN_BRIDGE_JAVAC);
		const cpArg=args[args.indexOf(kt?"-classpath":"-cp")+1];assert.deepEqual(cpArg.split(delimiter),[classes,...ctx.paths.map(p=>join(installed,p))]);
		const filename=basename(args.at(-1));if(!filename.startsWith("WrongMeter"))return call();
		try
		{await call();}catch(e)
		{
			assert.match(e.message,kt?/argument type mismatch/iu:/Pair<Object> cannot be converted to Pair<Meter>/u);
			ctx.rejections.push(filename);
			if(kt)
			{
				assert.deepEqual(ctx.rejections,["WrongMeter.java","WrongMeter.kt"]);
				const root=join(deployment,route);await mkdir(root);
				await cp(classes,join(root,"classes"),{recursive: true});const classHashes=await files(classes);
				assert.deepEqual(await files(join(root,"classes")),classHashes);
				for(const p of ctx.paths)
				{
					const dest=join(root,"deps",p);await mkdir(dirname(dest),{recursive: true});await copyFile(join(installed,p),dest);
					assert.equal(sha256(await readFile(dest)),ctx.closure[p]);
				}
				await save(join(root,"selection.json"),{paths: ctx.paths,closure: ctx.closure,resolvedPom: ctx.resolvedPom,classes: classHashes,rejections: ctx.rejections});
			}
			throw e;
		}
		assert.fail("Invalid field caller unexpectedly compiled: "+filename);
	};
}
/**
 * Run the relocated JVM field application against its original runtime.
 *
 * @param from - Original deployment directory.
 * @param moved - Destination of the relocated application.
 * @param runtime - Runtime selected by the installed package.
 * @param temporary - Temporary directory for the isolated application.
 */
export async function runMovedJvmFields(from,moved,runtime,temporary)
{
	// The untouched test has exited and its after-hook removed author, sources,
	// Maven cache, both original clients and their compiled classes.
	assert.deepEqual((await readdir(temporary)).filter(s=>s.startsWith("jvm-host-record-")),[]);
	await rename(from,moved);await missing(from);
	const input=JSON.parse(await readFile(join(moved,"selection.json")));
	const {paths,...metadata}=input,env={PATH: "/no-tools",LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"};
	const check=async()=>{assert.deepEqual(await files(join(moved,"classes")),input.classes);assert.deepEqual(await files(join(moved,"deps")),input.closure);};
	await check();await missing(join(runtime,"bin/javac"));const java=join(runtime,"bin/java");
	const modules=execFileSync(java,["--list-modules"],{env,encoding: "utf8"}).trim().split("\n");
	assert.deepEqual(modules.map(m=>m.split("@")[0]),["java.base"]);
	const observations={};for(const main of ["Installed","InstalledKt"])
	{
		const empty=await mkdtemp(join(temporary,"run-")),cp=[join(moved,"classes"),...paths.map(p=>join(moved,"deps",p))].join(delimiter);
		// The program checks its own object identities and fails if any no longer match.
		const {stdout,stderr}=await execute(java,["-XX:ActiveProcessorCount=1","-Xmx192m","-Xcheck:jni","--enable-native-access=ALL-UNNAMED","-Djava.io.tmpdir="+empty,"-cp",cp,main],{cwd: empty,env,timeout: 180000});
		assert.equal(stderr.trim(),"");observations[main]=stdout.trim();
	}
	await check();return {...metadata,observations,offline: true,sourceFree: true,compilerFree: true,secondMove: true};
}
