/** @file Two uncached Maven builds per author and four independent Java/Kotlin deployments. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {hostRecordInputs} from "./lib/candidate-host-record-inputs.mjs";
import {runMovedJvmFields} from "./lib/candidate-jvm-field-observer.mjs";
import {checkJvmFieldArchive,checkJvmFieldInstall,jvmFieldsTitle} from "./lib/candidate-jvm-host-field-archive.mjs";
import {checkCallbackMavenMirror} from "./lib/candidate-callback-maven-mirror.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkManagedHostFieldBuilds} from "./lib/repaired-managed-host-field-build.mjs";

const [checkout,dest,...extra]=process.argv.slice(2),repair=extra.length>0;assert.ok(checkout&&dest);assert.deepEqual(extra,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),out=resolve(dest),git=(...a)=>execFileSync("git",a,{cwd}),get=p=>git("show",product+":"+p);
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const inputs=hostRecordInputs("jvm",get),sha=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const controls={},approved=async p=>{const b=get(p);assert.deepEqual(await readFile(join(cwd,p)),b);controls[p]=sha256(b);return b;};
const entry=await approved(inputs.test);for(const p of ["native-host-import-check","offline-author-cli","native-effect-consumers","package-set"])await approved("tests/helpers/"+p+".mjs");
for(const p of ["Installed.java","Installed.kt","WrongMeter.java","WrongMeter.kt"])await approved("tests/fixtures/jvm-host-record/"+p);
for(const p of ["tests/fixtures/dotnet-host-record/Workshop.lean","tests/fixtures/jvm-sync-io/settings.xml","tests/fixtures/jvm-sync-io/prerequisites.xml","src/release/package-set-receipt.mjs"])await approved(p);
const scratch=await mkdtemp(join(tmpdir(),"lb-jvm-host-field-")),url=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
/**
 * Prepare a separate downstream application for the original installed client.
 *
 * @param root - Root of the isolated build or deployment.
 * @param trial - Recorded application trial.
 * @param temporary - Temporary directory for the isolated application.
 * @param deployment - Deployment settings for the downstream application.
 * @param pass - First or second isolated build.
 */
async function stage(root,trial,temporary,deployment,pass)
{
	const file=join(root,inputs.test),folder=dirname(file);await mkdir(folder,{recursive: true});await writeFile(file,entry,{flag: "wx"});
	await symlink(join(cwd,"src"),join(root,"src"),"dir");for(const k of ["native-host-import-check","offline-author-cli"])await symlink(join(cwd,"tests/helpers/"+k+".mjs"),join(folder,k+".mjs"));
	const wrapper=join(folder,"native-effect-consumers.mjs");await writeFile(wrapper,[
		"import {runNativeTool as run} from "+url("tests/helpers/native-effect-consumers.mjs")+";"
		, "import {retainPackageSetEvidence as retain} from "+url("tests/helpers/package-set.mjs")+";"
		, "import {observeJvmFieldTools} from "+JSON.stringify(new URL("./lib/candidate-jvm-field-observer.mjs",import.meta.url).href)+";"
		, "export const runNativeTool=observeJvmFieldTools({run,retain,..."+JSON.stringify({inputs,trial,temporary,deployment,...repair?{repairPass: pass}:{}})+"});"
	].join("\n"),{flag: "wx"});assert.equal(typeof (await import(pathToFileURL(wrapper))).runNativeTool,"function");return file;
}
try
{
	if(repair)
	{
		const runner="tests/helpers/native-effect-consumers.mjs";
		assert.equal(sha(inputs),"1c63dfd88205b25d0c53dae40de133e5ca3fa5ed3d4ac7f471d12fa63566edb3");
		assert.equal(controls[runner],"3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285");
		assert.equal(sha({...controls,[runner]: "7a2b3469f976d29de40b044f48317576d5553e331f2b2b1d87d294a6c1801651"}),"3502b8c7d25ca81799881dd2cd1be8ee9b40455c2b22e96129d1693fc92cd533");
	}
	if(dest==="--preflight")
	{
		await stage(join(scratch,"stage"),scratch,scratch,scratch);
		console.log("Verified frozen Java/Kotlin inputs and negative clients: "+sha({inputs,controls}));
	}else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);const runtime=join(scratch,"runtime");
		await checkCallbackMavenMirror(process.env.LEAN_BRIDGE_JVM_IO_M2_SEED);
		const java=await realpath(process.env.LEAN_BRIDGE_JAVA),jdk=dirname(dirname(java));
		execFileSync(join(jdk,"bin/jlink"),["--module-path",join(jdk,"jmods"),"--add-modules","java.base","--no-header-files","--no-man-pages","--output",runtime],{timeout: 120000});
		const ver=(cmd,args)=>execFileSync(cmd,args,{encoding: "utf8"}).trim();
		const tools={
			java: ver(java,["--version"])
			, javac: ver(process.env.LEAN_BRIDGE_JAVAC,["--version"])
			, runtime: ver(join(runtime,"bin/java"),["--list-modules"])
			, kotlinCompiler: sha256(await readFile(join(process.env.LEAN_BRIDGE_KOTLIN_HOME,"lib/kotlin-compiler.jar")))
			, maven: ver(process.env.LEAN_BRIDGE_MAVEN,["--version"]).split("\n")[0]};
		assert.match(tools.java,/22\.0\.2/u);assert.match(tools.javac,/22\.0\.2/u);assert.equal(tools.runtime,"java.base@22.0.2");
		await mkdir(out);const control=join(out,"control");await mkdir(control);const trials=[];
		for(const pass of ["first","second"])
		{
			const temporary=join(scratch,pass),deployment=join(scratch,pass+"-clients"),trial=join(out,pass),reports=join(control,pass);
			for(const d of [temporary,deployment,trial,reports])await mkdir(d);
			const file=await stage(join(scratch,pass+"-stage"),trial,temporary,deployment,pass);
			const env={...process.env,TMPDIR: temporary,LEAN_BRIDGE_CACHE: "off",LEAN_BRIDGE_JVM_HOST_RECORD_OUTPUT: reports};
			console.log("JVM host fields "+pass+" started");let tap;
			try
			{tap=execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",file],{cwd,env,encoding: "utf8",timeout: 3600000,maxBuffer: 4<<20});}
			catch(e)
			{console.error(String(e.stdout||"").slice(-15000));throw e;}
			checkCorpusTap(tap,jvmFieldsTitle);await writeFile(join(reports,"run.tap"),tap,{flag: "wx"});
			const packs={},results={},captures={};for(const route of ["ordinary","reviewed"])
			{
				const pack=await checkJvmFieldArchive(join(trial,route,"handoff"),route,inputs),i=await runMovedJvmFields(join(deployment,route),join(scratch,pass+"-"+route+"-moved"),runtime,temporary);
				checkJvmFieldInstall(pack,i);await save(join(trial,route,"installed.json"),i);
				const e=JSON.parse(await readFile(join(reports,route+".execution.json")));
				const old=JSON.parse(get("docs/evidence/jvm-host-record-20261126/"+route+".execution.json"));
				assert.deepEqual(e,{...old,packageSetSha256: pack.receipt});assert.deepEqual(e.observations,i.observations);
				assert.equal(sha256(await readFile(join(reports,route+".package-set.json"))),pack.receipt);
				if(repair)captures[route]=JSON.parse(await readFile(join(trial,route,"compiler.json")));
				packs[route]=pack;results[route]={install: sha(i),report: sha(e)};console.log(pass+" "+route+" installed JVM host fields "+sha({pack,results: results[route]}));
			}
			trials.push({pass,packs,results,tap: sha256(tap),...repair?{captures}:{}});guard();
		}
		assert.deepEqual(trials[0].packs,trials[1].packs);assert.notEqual(trials[0].packs.ordinary.receipt,trials[0].packs.reviewed.receipt);
		if(repair)checkManagedHostFieldBuilds(trials,"maven");
		const c={schemaVersion: 1,candidate: product,verifier,inputs,controls,tools,trials};await save(join(control,"comparison.json"),c);console.log("JVM host fields verified "+sha(c));
	}
}finally
{await rm(scratch,{recursive: true});}
