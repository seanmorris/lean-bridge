/** @file Compile the original callers against stock Maven's resolved classpath; send only classes, JARs and java.base to the runtime. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdir,mkdtemp,open,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {captureCorpusCompiler} from "../../tests/helpers/type-corpus-compiler.mjs";
import {javaCompilerOptions,jvmDiagnostics,jvmRun,kotlinCompilerOptions} from "../../tests/helpers/type-corpus-jvm-tools.mjs";

export const recursiveJvmRuntimeImage="sha256:c847a562cd51fccc7a4a756c7afe6fba01e5249a7c8d611e7501137f4bcbb7bd";
const runtimeProgram=`set -eu
tar -xf -
test "$(/work/runtime/bin/java --list-modules)" = java.base@22.0.2
test ! -e /work/runtime/bin/javac
mkdir /work/native
classpath="$1"
shift
for stage in installed relocated; do
  if test "$stage" = relocated; then mv /work/installed /work/relocated; test ! -e /work/installed; fi
  cd "/work/$stage"
  for main do
    /work/runtime/bin/java --enable-native-access=ALL-UNNAMED -Djava.io.tmpdir=/work/native -classpath "$classpath" "$main"
    test -z "$(ls -A /work/native)"
  done
done`;

/**
 * Preserve Maven's relative package paths when the caller checks its loaded code source.
 *
 * @param paths - Resolved classpath entries in load order.
 */
export function relocatedJvmClasspath(paths)
{
	if(paths===undefined)return "classes:package.jar:dependencies/*";
	assert.ok(Array.isArray(paths)&&paths.length&&new Set(paths).size===paths.length);
	for(const p of paths)assert.match(p,/^(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)+[A-Za-z0-9][A-Za-z0-9_.-]*\.jar$/u);
	return ["classes",...paths].join(":");
}
/**
 * Only the packaged application and a linked java.base JRE enter the networkless runtime.
 *
 * @param release - Directory of the installed JVM release.
 * @param scratch - Temporary workspace for the replay.
 * @param mains - Application entry points to execute.
 * @param paths - Resolved classpath entries in load order.
 */
export async function runRelocatedJvm(release,scratch,mains,paths)
{
	assert.ok(mains.length&&mains.every(n=>/^[A-Za-z][A-Za-z0-9]*$/u.test(n)));
	const classpath=relocatedJvmClasspath(paths);
	return runJvmImage(scratch,release,["installed","runtime"],runtimeProgram,[classpath,...mains]);
}

/**
 * Only the linked JRE and the installed classes/JARs enter the compatible guest.
 *
 * @param work - Private directory with the deployment and jlink output.
 * @param scratch - Private output directory for the runtime transport.
 * @param route - Ordinary or reviewed author.
 * @param jars - Flat Maven runtime classpath in resolution order.
 * @param main - Original public Ticket application.
 */
export function runTicketJvm(work,scratch,route,jars,main)
{
	assert.ok(["ordinary","reviewed"].includes(route));
	assert.ok(["JavaApplication","KotlinApplicationKt"].includes(main));
	assert.deepEqual([...jars].sort(),["annotations-13.0.jar","kotlin-stdlib-2.2.0.jar","tariff-quotes-1.0.0.jar"]);
	const deployment=route+"-deployment";
	const script=`set -eu
tar -xf -
test "$(/work/jre/bin/java --list-modules)" = java.base@22.0.2
test ! -e /work/jre/bin/javac
mkdir /work/native
cd "$1"
exec env -i PATH=/no-author-tools LANG=C.UTF-8 LEAN_NUM_THREADS=1 TMPDIR=/work/native /work/jre/bin/java --enable-native-access=ALL-UNNAMED -Xcheck:jni -XX:ActiveProcessorCount=1 -Xmx192m -Djava.io.tmpdir=/work/native -cp "$2" "$3"`;
	return runJvmImage(scratch,work,["jre",deployment+"/classes",...jars.map(name=>deployment+"/"+name)],script,
		[deployment,["classes",...jars].join(":"),main]).then(output=>output.trim());
}

const runJvmImage=async(scratch,release,files,program,args)=>{
	const tar=join(scratch,"runtime.tar");execFileSync("tar",["-cf",tar,"-C",release,...files]);
	const fd=await open(tar),cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;
	try
	{
		return runCleanStockApplication("docker",["run","--rm","--pull=never","--network=none","--read-only","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus",cpu]:[],"--memory=1800m","--tmpfs","/tmp:rw,exec,size=64m","--tmpfs","/work:rw,exec,size=650m","--workdir","/work","-i","--entrypoint","/bin/sh",recursiveJvmRuntimeImage,"-ec",program,"run",...args],{stdio: [fd.fd,"pipe","pipe"],encoding: "utf8",timeout: 360000,maxBuffer: 4<<20});
	}finally
	{await fd.close();}
};

/**
 * Install and exercise a recursive JVM caller against the resolved Maven package.
 *
 * @param install - Install the package and invoke the downstream checks.
 * @param handoff - Release handoff for the downstream application.
 * @param result - Original installed application observations.
 * @param profile - Downstream consumer profile.
 * @param original - Original client input for this host.
 * @param wire - Source of the shared Wire client helper.
 */
export async function installRecursiveJvmCaller(install,handoff,result,profile,original,wire)
{
	const r=result.jvm,java=profile==="java",ext=java?"java":"kt";
	return install("structured-callables",handoff,r,async({resolution,deploy,tools})=>{
		const scratch=await mkdtemp(join(tmpdir(),"lb-stock-recursive-jvm-"));
		try
{
			const project=join(scratch,"compile"),release=join(scratch,"release"),app=join(release,"installed"),classes=join(app,"classes");
			for(const path of [project,classes,join(project,"src"),join(project,"empty"),join(app,"dependencies")])await mkdir(path,{recursive: true});
			for(const [i,p] of resolution.paths.entries())await copyFile(join(deploy,p),i?join(app,"dependencies",basename(p)):join(app,"package.jar"),constants.COPYFILE_EXCL);
			const cp=resolution.paths.map(p=>join(deploy,p)).join(":"),sources={Wire: wire,Consumer: original.structured,RecursiveChecks: original.program,RecursiveExample: original.guide};
			for(const [name,src] of Object.entries(sources))await writeFile(join(project,"src",name+"."+(name==="Wire"?"java":ext)),src,{flag: "wx"});
			const clean={PATH: "/unavailable",HOME: project,LC_ALL: "C.UTF-8"};
			assert.equal((await jvmRun(tools.javac,["-version"],project,clean)).stdout.trim(),"javac 22.0.2");
			const javaArgs=["-J-XX:ActiveProcessorCount=1",...javaCompilerOptions,"-sourcepath","empty","-classpath",cp,"-d",classes];
			const kotlinHome=java?null:dirname(dirname(await realpath(process.env.LEAN_BRIDGE_KOTLINC)));
			const kotlinLaunch=java?[]:["-XX:ActiveProcessorCount=1","-Xmx512m","-classpath",join(kotlinHome,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",kotlinHome];
			if(!java)assert.match((await jvmRun(tools.java,[...kotlinLaunch,"-version"],project,clean)).stderr,/kotlinc-jvm 2\.2\.0 /u);
			const kotlinArgs=java?[]:[...kotlinLaunch,...kotlinCompilerOptions,"-jdk-home",tools.jdk,"-classpath",cp+":"+classes,"-d",classes];
			const names=["Consumer","RecursiveChecks","RecursiveExample"].map(n=>"src/"+n+"."+ext);
			await jvmRun(tools.javac,[...javaArgs,"src/Wire.java",...java?names:[]],project,clean);
			if(!java)await jvmRun(tools.java,[...kotlinArgs,...names],project,clean);
			const refusals=[];
			for(const entry of original.rejections.filter(v=>v.id.startsWith("recursive/")))
{
				const file="src/reject-"+entry.id.split("/")[1]+"."+ext;await writeFile(join(project,file),entry.source,{flag: "wx"});
				const output=await captureCorpusCompiler(java?tools.javac:tools.java,[...java?[...javaArgs,"-XDrawDiagnostics"]:kotlinArgs,file],project,clean);
				const diagnostics=jvmDiagnostics(output,entry,profile,project,file),prior=result.observation.results.find(v=>v.id===entry.id);
				assert.deepEqual(diagnostics,prior.diagnostics);refusals.push({id: entry.id,source: sha256(entry.source),diagnostics});
}
			assert.equal(refusals.length,java?10:12);
			await jvmRun(tools.jlink,["-J-XX:ActiveProcessorCount=1","--module-path",join(tools.jdk,"jmods"),"--add-modules","java.base","--no-header-files","--no-man-pages","--output",join(release,"runtime")],project,clean);
			await rm(project,{recursive: true});
			const output=await runRelocatedJvm(release,scratch,["RecursiveChecks","RecursiveExample",java?"Consumer":"ConsumerKt"]);
			const lines=output.trimEnd().split("\n");assert.equal(lines.length,10);
			const stages=["installed","relocated"].map((stage,i)=>{
				const j=i*5,recursive=JSON.parse(lines[j]),guide=lines.slice(j+1,j+4).join("\n")+"\n",seen=JSON.parse(lines[j+4]);
				assert.deepEqual(recursive,{profile,recursiveChecks: java?661:658});assert.equal(guide,"42\n20\n42\n");
				assert.equal(seen.apiLocation,"/work/"+stage+"/package.jar");assert.deepEqual(seen.errors,[]);
				const positive=result.observation.results.filter(v=>v.status!=="rejected-at-compile-time");
				assert.deepEqual({...seen,apiLocation: result.observation.apiLocation},{...result.observation,results: positive});
				return {stage,recursive,guide,observed: sha256(canonicalJson({...seen,apiLocation: "package.jar"})),apiLocation: seen.apiLocation,libs: seen.nativeLibraries};
			});
			return {profile,resolution,sources: Object.fromEntries(Object.entries(sources).map(([n,v])=>[n,sha256(v)])),refusals,stages,image: recursiveJvmRuntimeImage};
}finally
{await rm(scratch,{recursive: true});}
	});
}
