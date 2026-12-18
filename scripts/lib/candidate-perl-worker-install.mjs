/** @file Install all three actual CPAN archives in the same forced mode, then move the whole application. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {checkPerlWorkerOutput} from "./candidate-perl-worker-contract.mjs";
import {observeCursorPerlTrace,observePairPerlTrace,observeWorkerPerlTrace} from "./candidate-perl-worker-seal.mjs";
import {runPerlCursorClients} from "./candidate-perl-immediate.mjs";
import {pairRoles,runPerlPairClients} from "./candidate-perl-pair-client.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Install the Perl worker and execute its trial.
 *
 * @param options - Configuration for this trial.
 */
export const installPerlWorkerTrial=options=>installTrial(options,"worker");
/**
 * Install the Perl pair and execute its trial.
 *
 * @param options - Configuration for this trial.
 */
export const installPerlPairTrial=options=>installTrial(options,"pair");
/**
 * Install the Perl cursor and execute its trial.
 *
 * @param options - Configuration for this trial.
 */
export const installPerlCursorTrial=options=>installTrial(options,"cursor");
/**
 * Run the selected Perl installation and collect its client observations.
 *
 * @param options - Perl worker application, installation mode and package selection.
 * @param options.load - Load a helper from the immutable product checkout.
 * @param options.configuration - Interpreter and ABI configuration.
 * @param options.command - Command used to run the installed client.
 * @param options.mode - Installation or execution mode under test.
 * @param options.library - Library directory for the client dependencies.
 * @param options.components - Published component packages by profile.
 * @param options.clients - Downstream applications selected for this suite.
 * @param options.report - Recorded results for this route.
 * @param options.archiveOnly - Restrict the check to the supplied archives.
 * @param kind - Selected case or artifact type.
 */
async function installTrial({load,configuration,command,mode,library,components,clients,report,archiveOnly: requestedArchiveOnly=false},kind)
{
	const pair=kind==="pair",cursor=kind==="cursor",archiveOnly=pair||cursor||requestedArchiveOnly;
	const roles=pair?pairRoles:cursor?["Runtime","Dials"]:["Runtime","Workshop","Peer"];assert.deepEqual(Object.keys(components).sort(),[...roles].sort());
	assert.ok(["prebuilt-only","build-xs"].includes(mode));
	if(pair||cursor)
	{assert.equal(library,undefined);assert.deepEqual(Object.keys(clients).sort(),cursor?["consumer.pl","observations.pl"]:["failures.pl","installed-origin.pl","installed.pl"]);}
	if(kind==="worker"&&archiveOnly)
	{assert.equal(typeof library,"string");assert.ok(library.length);assert.deepEqual(Object.keys(clients).sort(),["error-policy.pl","installed-pair.pl","public.pl"]);}
	const {installCpanArchive}=await load("src/release/cpan-install.mjs"),{traceCpanInstall}=await load("src/release/cpan-install-trace.mjs");
	const {probeCheckedRecordPerl,checkedRecordPerlInstalledFiles}=await load("tests/helpers/checked-record-perl-install.mjs");
	const {copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs");
	const scratch=await mkdtemp(join(tmpdir(),"lb-cpan-worker-app-")),app=join(scratch,"application"),prefix=join(app,"prefix"),tools=join(scratch,"tools");
	try
	{
		await mkdir(app);await mkdir(tools);await mkdir(report,{recursive: true});const save=(f,x)=>writeFile(join(report,f),canonicalJson(x),{flag: "wx"});
		const programs=["make","tar","gzip","sh","cp","mv","rm","chmod","mkdir","touch","true"];
		if(mode==="build-xs")programs.push("cc","gcc","x86_64-linux-gnu-gcc","as","ld");
		for(const cmd of programs)await symlink("/usr/bin/"+cmd,join(tools,cmd));
		const env={...copiedCleanEnvironment,...library?{PERL5LIB: library}:{},PATH: tools,MAKEFLAGS: "-j1",LEAN_NUM_THREADS: "1",...mode==="build-xs"?{CC: "/usr/bin/cc",LD: "/usr/bin/cc"}:{}};
		const interpreter=await probeCheckedRecordPerl(configuration,command,scratch),traces={};
		// The frozen runtime tracer needs only its authenticated manifest. Pair consumers never receive a producer directory.
		const runtimeRoot=archiveOnly?join(scratch,"runtime-manifest"):components.Runtime.packageRoot;
		if(archiveOnly)
		{await mkdir(runtimeRoot);await writeFile(join(runtimeRoot,"lean-bridge-package.json"),canonicalJson(components.Runtime.manifest),{flag: "wx"});}
		for(const role of roles)
		{
			const p=components[role];
			assert.equal(p.manifest.module,"LeanBridge::"+role);
			if(archiveOnly)assert.equal(sha256(await readFile(p.archive)),p.sha);
			await installCpanArchive({archive: p.archive,workingRoot: scratch,prefix,perl: command,mode,environment: env});
			const dir=join(prefix,"lib/perl5",interpreter.identity.archname),installation=JSON.parse(await readFile(join(dir,"LeanBridge",role,"install-receipt.json")));
			const trace=role==="Runtime"?await traceCpanInstall({packageRoot: runtimeRoot,installRoot: dir}):null;
			traces[role]={installation,trace};
		}
		const files=await checkedRecordPerlInstalledFiles(prefix);
		const evidence={};for(const role of roles)
		{
			const entry=traces[role],{installation}=entry,p=components[role];
			const observe=pair?observePairPerlTrace:cursor?observeCursorPerlTrace:observeWorkerPerlTrace;
			const trace=entry.trace??=observe(p.manifest,installation,files,"lib/perl5/"+interpreter.identity.archname+"/",p.loader);
			checkProofPerlTrace({manifest: p.manifest,installation,trace,files,identity: interpreter.identity,mode,[kind+"Loader"]: p.loader});
			evidence[role]={archive: p.sha,operation: trace.operation,receipt: hash(installation),trace: hash(trace),xs: installation.outputSha256};
		}
		for(const [name,b] of Object.entries(clients))await writeFile(join(app,name),b,{flag: "wx"});
		const run=async dir=>{
			const lib=join(dir,"prefix/lib/perl5"),env={...copiedCleanEnvironment,EXPECT_PERL_LIB: lib,PERL5LIB: library?lib+":"+library:lib,LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"};
			const call=async(file,args)=>{const r=await runCopied(command,["-I"+lib,file,...args],dir,env);assert.equal(r.stderr,"");return r.stdout;};
			if(pair)return runPerlPairClients(call,interpreter.identity.archname,files,clients);
			if(cursor)return runPerlCursorClients(dir,call,interpreter.identity.archname,files);
			const result={public: await call("public.pl",[]),orders: []};
			for(const order of [["Workshop","Peer"],["Peer","Workshop"]])result.orders.push({order,pair: await call("installed-pair.pl",order),policy: JSON.parse(await call("error-policy.pl",order))});
			checkPerlWorkerOutput(result);return result;
		};
		const cold=await run(app),moved=join(scratch,"archived application");await rename(app,moved);const relocated=await run(moved);
		assert.deepEqual(relocated,cold);assert.deepEqual(await checkedRecordPerlInstalledFiles(join(moved,"prefix")),files);
		await save("traces.json",traces);await save("files.json",files);
		const row={configuration,mode,interpreter,evidence,files: hash(files),cold,relocated};await save("installed.json",row);return row;
	}finally
	{await rm(scratch,{recursive: true,force: true});}
}
