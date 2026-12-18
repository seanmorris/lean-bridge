/** @file Run real three-package stock CPAN installs, sealed-loader traces and unchanged host-field applications at both physical placements. */
import assert from "node:assert/strict";
import {lstat,mkdir,mkdtemp,readFile,rename,rm,symlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofModes} from "./candidate-perl-proof.mjs";
import {pairRoles,pairOrders,checkPerlPairClient} from "./candidate-perl-pair-client.mjs";
import {checkPairInstall} from "./candidate-perl-pair-replay.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {observePairPerlTrace} from "./candidate-perl-worker-seal.mjs";
import {resolveCpanPair,checkCpanPairResolution} from "./stock-cpan-pair-resolver.mjs";
import {normalizePerlPairProviders} from "./stock-perl-pair-providers.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * One actual interpreter, both forced XS modes, both original applications and both import orders.
 *
 * @param options - Immutable SDK helpers, selected Perl, exact three archives and source-pinned callers.
 */
export async function runStockPerlPair(options)
{
	const {load,configuration,command,packages,components,clients,records,tools: toolPins}=options,{probeCheckedRecordPerl,checkedRecordPerlInstalledFiles}=await load("tests/helpers/checked-record-perl-install.mjs"),{copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs"),{traceCpanInstall}=await load("src/release/cpan-install-trace.mjs"),runs=[];assert.deepEqual(Object.keys(components).sort(),[...pairRoles].sort());for(const mode of perlProofModes)
	{
		const scratch=await mkdtemp(join(tmpdir(),"stock-host-field-")),app=join(scratch,"application"),prefix=join(app,"prefix"),tools=join(scratch,"tools"),report=join(records,configuration,mode);try
		{
			await mkdir(app);await mkdir(tools);await mkdir(report,{recursive: true});const save=(name,v)=>writeFile(join(report,name+".json"),canonicalJson(v),{flag: "wx"}),programs=["make","tar","gzip","gunzip","sh","cp","mv","rm","chmod","mkdir","touch","true"];if(mode==="build-xs")programs.push("cc","gcc","x86_64-linux-gnu-gcc","as","ld");await symlink(command,join(tools,"perl"));for(const name of programs)await symlink("/usr/bin/"+name,join(tools,name));const environment={...copiedCleanEnvironment,PATH: tools,MAKEFLAGS: "-j1",LEAN_NUM_THREADS: "1",...mode==="build-xs"?{CC: "/usr/bin/cc",LD: "/usr/bin/cc"}:{}},interpreter=await probeCheckedRecordPerl(configuration,command,app),archives=Object.fromEntries(pairRoles.map(role=>["LeanBridge::"+role,components[role].archive])),resolution=await resolveCpanPair({root: scratch,prefix,command,mode,environment,packages,archives,runCopied});checkCpanPairResolution(resolution,packages,toolPins);await save("resolution",resolution);const files=await checkedRecordPerlInstalledFiles(prefix),base="lib/perl5/"+interpreter.identity.archname+"/",traces={},evidence={};await save("files",files);const runtimeRoot=join(scratch,"runtime-manifest");await mkdir(runtimeRoot);await writeFile(join(runtimeRoot,"lean-bridge-package.json"),canonicalJson(components.Runtime.manifest),{flag: "wx"});for(const role of pairRoles)
			{
				const installation=JSON.parse(await readFile(join(prefix,base,"LeanBridge",role,"install-receipt.json"))),p=components[role];
				// The frozen SDK traces Runtime. For host components, attribute the exact archived loader's sole installer seal and every actual installed byte.
				const trace=role==="Runtime"?await traceCpanInstall({packageRoot: runtimeRoot,installRoot: join(prefix,base)}):observePairPerlTrace(p.manifest,installation,files,base,p.loader);checkProofPerlTrace({manifest: p.manifest,installation,trace,files,identity: interpreter.identity,mode,pairLoader: p.loader});traces[role]={installation,trace};evidence[role]={archive: p.sha,operation: trace.operation,receipt: hash(installation),trace: hash(trace),xs: installation.outputSha256};
			}await save("traces",traces);for(const [name,b]of Object.entries(clients))await writeFile(join(app,name),b,{flag: "wx"});const run=async cwd=>{
				for(const [name,b]of Object.entries(clients))assert.deepEqual(await readFile(join(cwd,name)),b);const cold=[],providers=[],installed=join(cwd,"prefix"),env={...copiedCleanEnvironment,EXPECT_PERL_LIB: join(installed,"lib/perl5"),PERL5LIB: join(installed,"lib/perl5"),LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"};for(const order of pairOrders)for(const client of ["installed.pl","failures.pl"])
				{
					const observed=client+"-"+order.join("-")+".providers.json",r=await runCopied(command,["-I"+cwd,"-MObservePackages="+[installed,observed].join(","),"installed-origin.pl",client,...order],cwd,env);assert.equal(r.stderr,"");const value=JSON.parse(r.stdout);assert.equal(r.stdout,JSON.stringify(JSON.parse(canonicalJson(value)))+"\n");checkPerlPairClient(value,client,order,interpreter.identity.archname,files);cold.push({...value,source: sha256(clients[client])});providers.push(normalizePerlPairProviders(JSON.parse(await readFile(join(cwd,observed))),{prefix: installed,files,command,interpreter}));
				}return {calls: cold,providers};
			};const before=await run(app),moved=join(scratch,"moved application");await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});const after=await run(moved);await assert.rejects(lstat(app),{code: "ENOENT"});assert.deepEqual(before,after);assert.deepEqual(await checkedRecordPerlInstalledFiles(join(moved,"prefix")),files);const row={configuration,mode,interpreter,evidence,files: hash(files),cold: before.calls,relocated: after.calls,resolution: hash(resolution),coldProviders: before.providers,relocatedProviders: after.providers,observer: sha256(clients["ObservePackages.pm"])};checkPairInstall(row,traces,files,{configuration,mode,executable: interpreter.executableSha256,packages: Object.fromEntries(pairRoles.map(role=>[role,{archive: components[role].sha,manifest: components[role].manifest,loader: components[role].loader}])),clients});await save("installed",row);runs.push({row,resolution,traces,files});
		}finally
		{await rm(scratch,{recursive: true});}
	}return runs;
}
