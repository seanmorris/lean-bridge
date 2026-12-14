/** @file Run full original synchronous Perl iterator applications through automatic stock CPAN dependency resolution and physical relocation. */
import assert from "node:assert/strict";
import {lstat,mkdir,mkdtemp,readFile,rename,rm,symlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofModes} from "./candidate-perl-proof.mjs";
import {runPerlCursorClients} from "./candidate-perl-immediate.mjs";
import {checkCursorInstall} from "./candidate-perl-cursor-replay.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {observeCursorPerlTrace} from "./candidate-perl-worker-seal.mjs";
import {resolveCpanComponent} from "./successor-cpan-resolver.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {normalizePerlCursorProviders} from "./stock-perl-cursor-providers.mjs";
const hash=v=>sha256(canonicalJson(v)),roles=["Runtime","Dials"];
/**
 * One actual interpreter, both forced XS modes and all unchanged public/finalizer/boundary programs.
 *
 * @param options - Immutable SDK helpers, actual archives, selected Perl and source-pinned public callers.
 */
export async function runStockPerlCursor(options)
{
	const {load,configuration,command,packages,handoff,components,clients,records,tools: toolPins}=options,{probeCheckedRecordPerl,checkedRecordPerlInstalledFiles}=await load("tests/helpers/checked-record-perl-install.mjs"),{copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs"),{traceCpanInstall}=await load("src/release/cpan-install-trace.mjs"),runs=[];assert.deepEqual(Object.keys(components).sort(),[...roles].sort());for(const mode of perlProofModes)
	{
		const scratch=await mkdtemp(join(tmpdir(),"stock-perl-iterator-")),app=join(scratch,"application"),prefix=join(app,"prefix"),tools=join(scratch,"tools"),report=join(records,configuration,mode);try
		{
			await mkdir(app);await mkdir(tools);await mkdir(report,{recursive: true});const save=(name,v)=>writeFile(join(report,name+".json"),canonicalJson(v),{flag: "wx"}),programs=["make","tar","gzip","gunzip","sh","cp","mv","rm","chmod","mkdir","touch","true"];if(mode==="build-xs")programs.push("cc","gcc","x86_64-linux-gnu-gcc","as","ld");await symlink(command,join(tools,"perl"));for(const name of programs)await symlink("/usr/bin/"+name,join(tools,name));const environment={...copiedCleanEnvironment,PATH: tools,MAKEFLAGS: "-j1",LEAN_NUM_THREADS: "1",...mode==="build-xs"?{CC: "/usr/bin/cc",LD: "/usr/bin/cc"}:{}},interpreter=await probeCheckedRecordPerl(configuration,command,app),resolution=await resolveCpanComponent({root: scratch,prefix,command,mode,environment,packages,handoff,module: "LeanBridge::Dials",runCopied});checkCpanResolution(resolution,packages,"LeanBridge::Dials",toolPins);await save("resolution",resolution);const files=await checkedRecordPerlInstalledFiles(prefix),base="lib/perl5/"+interpreter.identity.archname+"/",traces={},evidence={};await save("files",files);const runtimeRoot=join(scratch,"runtime-manifest");await mkdir(runtimeRoot);await writeFile(join(runtimeRoot,"lean-bridge-package.json"),canonicalJson(components.Runtime.manifest),{flag: "wx"});for(const role of roles)
			{
				const installation=JSON.parse(await readFile(join(prefix,base,"LeanBridge",role,"install-receipt.json"))),p=components[role],trace=role==="Runtime"?await traceCpanInstall({packageRoot: runtimeRoot,installRoot: join(prefix,base)}):observeCursorPerlTrace(p.manifest,installation,files,base,p.loader);checkProofPerlTrace({manifest: p.manifest,installation,trace,files,identity: interpreter.identity,mode,cursorLoader: p.loader});traces[role]={installation,trace};evidence[role]={archive: p.sha,operation: trace.operation,receipt: hash(installation),trace: hash(trace),xs: installation.outputSha256};
			}await save("traces",traces);for(const [name,b]of Object.entries(clients))await writeFile(join(app,name),b,{flag: "wx"});const run=async(cwd,phase)=>{
				for(const [name,b]of Object.entries(clients))assert.deepEqual(await readFile(join(cwd,name)),b);const providers=[],installed=join(cwd,"prefix"),env={...copiedCleanEnvironment,EXPECT_PERL_LIB: join(installed,"lib/perl5"),PERL5LIB: join(installed,"lib/perl5"),LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"},calls=await runPerlCursorClients(cwd,async(name,args)=>{
					const observed=join(report,phase+"-"+name+"-"+args.join("-")+".providers.json");await assert.rejects(lstat(observed),{code: "ENOENT"});const r=await runCopied(command,["-I"+cwd,"-MObserveCursor="+[installed,observed].join(","),name,...args],cwd,env);assert.equal(r.stderr,"");providers.push(normalizePerlCursorProviders(JSON.parse(await readFile(observed)),{prefix: installed,files,command,interpreter}));return r.stdout;
				},interpreter.identity.archname,files);assert.equal(providers.length,4);return {calls,providers};
			};const before=await run(app,"cold"),moved=join(scratch,"moved application");await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});const after=await run(moved,"relocated");await assert.rejects(lstat(app),{code: "ENOENT"});assert.deepEqual(before,after);assert.deepEqual(await checkedRecordPerlInstalledFiles(join(moved,"prefix")),files);const row={configuration,mode,interpreter,evidence,files: hash(files),cold: before.calls,relocated: after.calls,resolution: hash(resolution),coldProviders: before.providers,relocatedProviders: after.providers,observer: sha256(clients["ObserveCursor.pm"])};checkCursorInstall(row,traces,files,{configuration,mode,executable: interpreter.executableSha256,components: Object.fromEntries(roles.map(role=>[role,{sha: components[role].sha,manifest: components[role].manifest,loader: components[role].loader}]))});await save("installed",row);runs.push({row,resolution,traces,files});
		}finally
		{await rm(scratch,{recursive: true});}
	}return runs;
}
