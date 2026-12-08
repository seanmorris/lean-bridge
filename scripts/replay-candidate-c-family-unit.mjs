/** @file Compile a real Unit argument observer against each previously verified C/C++ distribution. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {chmod,cp,link,mkdir,mkdtemp,readFile,realpath,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths,verifyNativeFiles} from "../src/build/native-artifacts.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkCFamilyBuild} from "./lib/candidate-c-family-corpus.mjs";
import {unitCallbackContract,unitImage,unitRoutes} from "./lib/candidate-jvm-unit.mjs";
import {checkNativeUnitLog,nativeUnitOutcome} from "./lib/candidate-c-family-unit.mjs";

const [profile,dest,zipArg,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(nativeUnitOutcome,profile) && dest && !extra.length,"Expected c|cpp, new receipt, optional original ZIP");
const suite=profile+"-callables",out=resolve(dest),zip=zipArg ? await realpath(zipArg) : null;
const root=fileURLToPath(new URL("../",import.meta.url)),fixtures=join(root,"tests/fixtures/candidate-unit-consumers"),dir=join(root,"docs/evidence/candidate-226b7fe8");
const ledger=JSON.parse(await readFile(join(dir,"ledger.json"))),bytes=await readFile(join(dir,"c-family-"+suite+".json")),base=JSON.parse(bytes),pin=ledger.cFamilyCorpus[suite];
assert.deepEqual([sha256(bytes),base.candidate,base.scope,base.suite],[pin.sha256,corpusCandidate,"installed-native-corpus-archive",suite]);
const h=base.hosted;assert.deepEqual([h.upload,h.digest,h.conclusion],[pin.upload,pin.digest,"success"]);assert.deepEqual(base.rows.map(v=>[v.profile,v.path]),unitRoutes.map(r=>[profile,r]));
const docker=(args,timeout=90000)=>execFileSync("docker",args,{encoding: "utf8",timeout,maxBuffer: 2<<20}).trimEnd();
const image=docker(["image","inspect",unitImage,"--format","{{.Id}}"]);assert.match(image,/^sha256:[a-f0-9]{64}$/u);
const room=await statfs(tmpdir());assert.ok(room.bsize*room.bavail>800*1024**2,"Use scratch with space for one native package replay");
const caller="UnitCaller."+profile,source=await readFile(join(fixtures,caller)),shell=await readFile(join(fixtures,"run-c-family.sh")),compiler=profile==="c"?"/usr/bin/cc":"/usr/bin/c++";
const compileEnv={PATH: "/usr/bin:/bin",LC_ALL: "C",PKG_CONFIG_PATH: "",LEAN_BRIDGE_LEAN_PREFIX: "/unavailable"};
const routes=[],a={id: h.upload,size_in_bytes: h.bytes,digest: h.digest};
await withBoundedCandidateArchive(a,zip,330,async folder=>{
	const comparison=JSON.parse(await readFile(join(folder,"comparison.json")));assert.equal(comparison.candidate,corpusCandidate);assert.equal(comparison.verifier,base.verifier);
	const first=join(folder,"first");
	for(const pass of ["first","second"])
	{
		const f=join(folder,pass);assert.deepEqual(await checkCFamilyBuild(f,suite,pass==="second"?first:null),comparison.rows);
		assert.equal(sha256(await readFile(join(f,"report.json"))),base.originals[pass].report);
		assert.equal(sha256(await readFile(join(f,"run.tap"))),base.originals[pass].tap);
	}
	for(const old of base.rows)
	{
		const route=old.path,original=join(first,route,"handoff",old.archive.path),name=basename(original,".tar.gz");assert.equal(await archiveDigest(original),old.archive.sha256);
		const work=await mkdtemp(join(tmpdir(),"lb-native-unit-")),input=join(work,"input"),client=join(input,"client");
		let container;
		try
		{
			// The pinned parent verified a regular-file-only tar and every member's digest. Recheck the installed tree.
			execFileSync("tar",["--no-same-owner","--no-same-permissions","-xzf",original,"-C",work]);
			const installed=join(work,name),manifest=await readFile(join(installed,"lean-bridge-package.json")),m=JSON.parse(manifest);
			assert.equal(sha256(manifest),old.manifest);assert.equal(sha256(canonicalJson(m.files)),old.files);
			assert.deepEqual(await nativeArtifactPaths(installed),[...Object.keys(m.files),"lean-bridge-package.json"].sort());await verifyNativeFiles(installed,m.files);
			const model=await readFile(join(installed,"share/lean-bridge/component/model.json")),ir=JSON.parse(model).bindingIr;
			assert.deepEqual([sha256(model),hashBindingIr(ir),m.runtimeIdentity],[old.model,old.binding,old.runtime]);const contract=unitCallbackContract(ir);
			const header="include/callables."+(profile==="c"?"h":"hpp");assert.equal(m.files[header].sha256,old.header);
			const pc={...compileEnv,PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig")};
			const flags=execFileSync("/usr/bin/pkg-config",["--cflags","--libs",m.pkgConfig],{env: pc,encoding: "utf8"}).trim().split(/\s+/u);
			const rpaths=flags.filter(x=>x.startsWith("-Wl,-rpath,"));assert.equal(rpaths.length,1);assert.equal(await realpath(rpaths[0].slice(11)),join(installed,"lib"));
			await mkdir(join(client,"lib"),{recursive: true});const libs={};
			for(const [f,file] of Object.entries(m.files).filter(([k])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)))
			{await link(join(installed,f),join(client,f));libs[basename(f)]=file.sha256;}
			await cp(join(fixtures,"run-c-family.sh"),join(input,"run.sh"));
			const exe=join(client,"caller");
			// The build host may have an older libc than the package floor. Link against the
			// actual runtime's libc and loader, without allowing unresolved shared symbols.
			const sys=join(work,"target-system");await mkdir(sys);
			container=docker(["create","--pull=never","--network=none",unitImage,"/bin/true"]);assert.match(container,/^[a-f0-9]{64}$/u);
			for(const n of ["libc.so.6","ld-linux-x86-64.so.2"]) docker(["cp","-L",container+":/usr/lib/x86_64-linux-gnu/"+n,join(sys,n)]);
			docker(["rm",container]);container=undefined;
			execFileSync(compiler,["-std="+(profile==="c"?"c11":"c++20"),"-Wall","-Wextra","-Werror",join(fixtures,caller),...flags.map(x=>x===rpaths[0]?"-Wl,-rpath,$ORIGIN/lib":x),"-Wl,-rpath-link,"+sys,join(sys,"libc.so.6"),join(sys,"ld-linux-x86-64.so.2"),"-o",exe],{cwd: work,env: pc,timeout: 90000});
			assert.match(execFileSync("readelf",["-d",exe],{encoding: "utf8"}),/\((?:RPATH|RUNPATH)\)[^\n]*\[\$ORIGIN\/lib\]/u);
			const executable=await archiveDigest(exe);await rm(installed,{recursive: true});await chmod(exe,0o755);
			container=docker(["create","--pull=never","--network=none","--cpus=1","--memory=512m","--pids-limit=96","--cap-drop=ALL","--security-opt=no-new-privileges","--user","65534:65534",unitImage,"/bin/sh","/input/run.sh"]);assert.match(container,/^[a-f0-9]{64}$/u);
			docker(["cp",input,container+":/input"]);const stdout=docker(["start","-a",container],120000);assert.equal(docker(["inspect","--format","{{.State.ExitCode}}",container]),"0",stdout);
			routes.push({route,archive: old.archive.sha256,receipt: old.receipt,binding: old.binding,model: old.model,manifest: old.manifest,header: old.header,runtime: old.runtime,contract,executable,libs,observation: checkNativeUnitLog(profile,stdout,executable,libs)});
		}
		finally
{try
{if(container && /^[a-f0-9]{64}$/u.test(container)) docker(["rm","-f",container]);}finally
{await rm(work,{recursive: true});}}
	}
});
const b=canonicalJson({schemaVersion: 1,candidate: corpusCandidate,scope: "installed-"+profile+"-unit-callback-parameter",profile,parent: sha256(bytes),upload: h.upload,zip: h.digest,image,distribution: unitImage,caller: sha256(source),script: sha256(shell),compiler: {version: execFileSync(compiler,["-dumpfullversion"],{encoding: "utf8"}).trim(),sha256: await archiveDigest(compiler)},routes});
await writeFile(out,b,{flag: "wx"});console.log(profile+" installed Unit callbacks: "+sha256(b));
