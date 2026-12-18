/** @file Install the existing worker releases again without a Lean toolchain; run only public applications. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,cp,lstat,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,delimiter,dirname,join,relative,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {readJvmWorkerHandoff} from "./lib/candidate-jvm-worker-evidence.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {workerDonor,workerReview,workerDeliverySources,workerDeliverySites,installedWorkerClasspath,programs,checkWorkerDeliveryTrial} from "./lib/candidate-jvm-worker-delivery.mjs";
const args=process.argv.slice(2),control=args[0]==="--controls",repair=args[0]==="--repair",fresh=repair||control;if(fresh)args.shift();
const [inputPath,destination,repairReceipt,...extra]=args;assert.ok(inputPath&&destination&&!extra.length&&Boolean(repairReceipt)===repair);
const product="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9",candidate=repair?product:corpusCandidate;
const checkout=resolve(inputPath),verifier=dirname(dirname(fileURLToPath(import.meta.url))),hash=v=>sha256(canonicalJson(v));
const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim(),absent=p=>assert.rejects(lstat(p),{code: "ENOENT"});
assert.equal(git(checkout,"rev-parse","HEAD"),fresh?product:candidate);assert.equal(git(checkout,"status","--porcelain","--untracked-files=no"),"");
const donorBytes=await readFile(repair?repairReceipt:join(verifier,"docs/evidence/candidate-226b7fe8/jvm-workers.json"));if(!repair)assert.equal(sha256(donorBytes),workerDonor);
const donor=JSON.parse(donorBytes);assert.equal(donor.candidate,candidate);
if(repair)
{
	const {repairedJvmWorkerBuildReceipt}=await import("./lib/repaired-jvm-worker-inventory.mjs");
	repairedJvmWorkerBuildReceipt(await readFile(join(verifier,"docs/evidence/candidate-226b7fe8/jvm-workers.json")),donorBytes);
}
const inputs=await workerDeliverySources(checkout,verifier,donor);assert.equal(donor.packs.reviewed.ir,workerReview);
if(fresh)
{
	const earlier=await readFile(join(verifier,"docs/evidence/candidate-226b7fe8/jvm-worker-delivery.json"));assert.equal(sha256(earlier),"535e822b312448b9c26bd53089a380be2cac3989fac08dac449395a96b8b8e66");
	assert.deepEqual(inputs,JSON.parse(earlier).report.inputs);
}
if(destination==="--preflight")
{console.log("Matched candidate worker applications and prior independent review "+workerReview);process.exit(0);}
const rev=git(verifier,"rev-parse","HEAD");if(!fresh)assert.equal(rev,process.env.GITHUB_SHA);
const dir=await mkdtemp(join(tmpdir(),"lb-jvm-delivery-")),run=(cmd,args,cwd=dir,env=process.env)=>execFileSync(cmd,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20,stdio: ["ignore","pipe","pipe"]}).trim();
const env=process.env,seed=env.LEAN_BRIDGE_JVM_IO_M2_SEED,sdk=env.LEAN_BRIDGE_KOTLIN_HOME,jdk=env.JAVA_HOME,java=join(jdk,"bin/java"),javac=join(jdk,"bin/javac"),runtime=join(dir,"runtime");
const guest=fresh?JSON.parse(env.LEAN_BRIDGE_WORKER_JRE_PREFIX??"[]"):[];assert.ok(Array.isArray(guest)&&guest.every(v=>typeof v==="string"));
if(guest.length)assert.ok(guest[0].startsWith("/"));
const runJre=(jre,args,cwd,env)=>{
	const [command,...argv]=[...guest,jre,...args];
	return runCleanStockApplication(command,argv,{cwd,env,timeout: 180000,maxBuffer: 4<<20}).trim();
};
const pathsHashes=async root=>Object.fromEntries(await Promise.all((await nativeArtifactPaths(root)).map(async p=>[p,sha256(await readFile(join(root,p)))])));
const routes=["ordinary","reviewed"],packs={},sites={},groups={};
try
{
	const donorRun=JSON.parse(corpusApi("runs/"+donor.hosted.run));
	assert.deepEqual([donorRun.head_sha,donorRun.run_attempt,donorRun.conclusion],[donor.verifier,1,"success"]);
	for(const route of [...routes,"peer"])
	{
		const a=donor.hosted.uploads[route],meta=JSON.parse(corpusApi("artifacts/"+a.id));
		assert.deepEqual([meta.id,meta.size_in_bytes,meta.digest,meta.workflow_run.id,meta.expired],[a.id,a.bytes,a.digest,donor.hosted.run,false]);
		await withBoundedCandidateArchive(meta,null,160,async root=>{
			packs[route]=await readJvmWorkerHandoff(root,route);assert.deepEqual(packs[route],donor.packs[route]);
			const b=await readFile(join(root,"binding-ir.json"));assert.equal(sha256(b),packs[route].ir);
			if(route!=="peer")
{sites[route]=workerDeliverySites(JSON.parse(b));assert.equal(sites[route].publicIr,workerReview);}
			const dst=join(dir,"publisher",route);await mkdir(dst,{recursive: true});for(const ar of packs[route].artifacts)await copyFile(join(root,ar.path),join(dst,basename(ar.path)),constants.COPYFILE_EXCL);
		});
	}
	assert.deepEqual(sites.ordinary,sites.reviewed);await absent(join(seed,"org/leanbridge"));
	const tools={java: run(java,["--version"]),javac: run(javac,["--version"]),compiler: sha256(await readFile(join(sdk,"lib/kotlin-compiler.jar")))};
	assert.match(tools.java,/22\.0\.2/u);assert.equal(tools.javac,"javac 22.0.2");
	run(join(jdk,"bin/jlink"),["--add-modules","java.base,jdk.unsupported","--no-man-pages","--no-header-files","--output",runtime]);
	const envRun={PATH: "/no-tools",LC_ALL: "C.UTF-8",LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"},jre=join(runtime,"bin/java");
	await absent(join(runtime,"bin/javac"));tools.modules=runJre(jre,["--list-modules"],dir,envRun).split("\n");assert.deepEqual(tools.modules,["java.base@22.0.2","jdk.unsupported@22.0.2"]);
	for(const route of routes)
	{groups[route]=[];for(const pass of ["first","second"])
	{
		const stage=await mkdtemp(join(dir,"install-")),repo=join(stage,"m2"),project=join(stage,"buildapp"),selected=join(stage,"deployment"),deps=join(selected,"deps"),classes=join(selected,"classes");
		await cp(seed,repo,{recursive: true});await absent(join(repo,"org/leanbridge"));await mkdir(project);await mkdir(classes,{recursive: true});
		const mvn=(...args)=>run("mvn",["-B","--offline","--quiet","--no-transfer-progress","-s",join(checkout,"tests/fixtures/jvm-sync-io/settings.xml"),"-Dmaven.repo.local="+repo,...args],project);
		const names=[route,"peer"].map(r=>packs[r].name.split(":")[1]);await writeFile(join(project,"pom.xml"),'<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion><groupId>app</groupId><artifactId>delivery</artifactId><version>1</version><dependencies>'+names.map(n=>'<dependency><groupId>org.leanbridge</groupId><artifactId>'+n+'</artifactId><version>1.0.0</version></dependency>').join("")+'</dependencies></project>',{flag: "wx"});
		for(const r of [route,"peer"])
		{const [jar,pom]=packs[r].artifacts.map(a=>join(dir,"publisher",r,basename(a.path)));mvn("org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file","-Dfile="+jar,"-DpomFile="+pom);}
		mvn("org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath","-Dmdep.outputFile=classpath");
		const paths=(await readFile(join(project,"classpath"),"utf8")).trim().split(delimiter).map(p=>relative(repo,p));
		const {closure,poms}=installedWorkerClasspath(packs,route);assert.deepEqual([...paths].sort(),Object.keys(closure).sort());
		for(const [p,h] of Object.entries(poms))assert.equal(sha256(await readFile(join(repo,p))),h);
		for(const p of paths)
		{const target=join(deps,p);await mkdir(dirname(target),{recursive: true});await copyFile(join(repo,p),target,constants.COPYFILE_EXCL);}
		assert.deepEqual(await pathsHashes(deps),closure);
		const sources=[];for(const {file,source} of Object.values(programs))
		{
			const from=join(source==="candidate"?checkout:verifier,"tests/fixtures",source==="candidate"?"jvm-host-workers":"candidate-jvm-worker-delivery",file),dst=join(project,file);await copyFile(from,dst);assert.equal(sha256(await readFile(dst)),inputs[file]);sources.push(dst);
		}
		const classpath=[classes,...paths.map(p=>join(deps,p))].join(delimiter);
		run(javac,["--release","22","-proc:none","-cp",classpath,"-d",classes,...sources.filter(f=>f.endsWith(".java"))],project);
		run(java,["-XX:ActiveProcessorCount=1","-Xmx384m","-cp",join(sdk,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",sdk,"-jdk-home",jdk,"-no-stdlib","-no-reflect","-Werror","-jvm-target","22","-classpath",classpath,"-d",classes,...sources.filter(f=>f.endsWith(".kt"))],project);
		const outputs=[],compiled=await pathsHashes(classes);for(const main of Object.keys(programs))assert.ok(compiled[main+".class"]);
		await rm(repo,{recursive: true});await rm(project,{recursive: true});await absent(repo);await absent(project);
		let app=selected;for(const mode of ["installed","relocated"])
		{
			if(mode==="relocated")
			{app=join(stage,"standalone deployment");await rename(selected,app);await absent(selected);}
			const libs=join(app,"deps"),cls=join(app,"classes");assert.deepEqual(await pathsHashes(libs),closure);assert.deepEqual(await pathsHashes(cls),compiled);
			for(const [main,spec] of Object.entries(programs))for(const order of spec.source==="candidate"?["ordinary-first","peer-first"]:["ordinary-first"])
			{
				const empty=await mkdtemp(join(stage,"runtime-"));const out=runJre(jre,["-XX:ActiveProcessorCount=1","-Xmx192m","--enable-native-access=ALL-UNNAMED","-Djava.io.tmpdir="+empty,"-cp",[cls,...paths.map(p=>join(libs,p))].join(delimiter),main,order],empty,envRun);assert.equal(out,spec.message);outputs.push({mode,main,order,out});
				await rm(empty,{recursive: true});
			}
		}
		const semantic={closure,poms,compiled,outputs},row={pass,semantic};console.log(route+"/"+pass+" verified relocated JVM delivery "+checkWorkerDeliveryTrial(row,pass,packs,route));groups[route].push(row);await rm(stage,{recursive: true});
	}assert.deepEqual(groups[route][0].semantic,groups[route][1].semantic);}
	const data={schemaVersion: 1,candidate,verifier: rev,donor: sha256(donorBytes),inputs,tools,sites,groups,...fresh?{scope: repair?"repaired-stock-jvm-worker-applications":"historical-stock-jvm-worker-applications"}:{}};
	if(fresh)
	{
		const {checkJvmWorkerInstalls}=await import("./lib/repaired-jvm-worker-inventory.mjs");
		checkJvmWorkerInstalls(await readFile(join(verifier,"docs/evidence/candidate-226b7fe8/jvm-worker-delivery.json")),donor,data,repair);
	}
	await writeFile(resolve(destination),canonicalJson(data),{flag: "wx"});console.log("Verified installed JVM worker delivery "+hash(data));
}catch(e)
{if(e.stderr)console.error(e.stderr.toString());if(e.stdout)console.error(e.stdout.toString());throw e;}finally
{await rm(dir,{recursive: true});}
