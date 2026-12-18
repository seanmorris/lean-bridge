/** @file Run both downstream CPAN delivery modes against one verified direct-proof handoff. */
import assert from "node:assert/strict";
import { mkdir,mkdtemp,readFile,readdir,rm,symlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";

export const perlProofConfigs=["5.36.3-threaded","5.36.3-unthreaded","5.38.2-threaded","5.38.2-unthreaded"];
export const perlProofModes=["prebuilt-only","build-xs"];
const installerModules=["DirectProofErasure","Callables","Collections","Structured","HostNullDemo","NativeFin","FinReplies","OptionalParameters","DependentFin","Specialized","TariffQuotes","StructuralSubtypes","Aliases","Compounds","Variants","Recursive"];
const archivedOnly=["ReviewedCallbacks","CallbackSubtypes","Workshop","Peer","Gauge","Inspector","Dials"];
/**
 * Restrict a module to the list exercised by this installer or its archive replay.
 *
 * @param name - Fully qualified generated module.
 * @param options - Evidence context.
 * @param options.archive - Whether archive-only modules are permitted.
 */
export function checkPerlEvidenceModule(name,{archive=false}={})
{
	assert.equal(typeof archive,"boolean","Select archived evidence modules explicitly");
	const names=archive?[...installerModules,...archivedOnly]:installerModules;
	assert.ok(names.some(n=>name==="LeanBridge::"+n),"Unexpected CPAN evidence module: "+name);
}
const abiKey=a=>[a.api_version,a.useithreads].join(":");
const expectedAbi=c=>c.split(".")[1]+":"+(c.endsWith("-threaded") ? "define" : "");
const boundary='use strict; use warnings; use LeanBridge::DirectProofErasure; my $f=\\&LeanBridge::DirectProofErasure::keep; for my $v (0,2147483647,4294967295) {die "value" unless $f->($v)==$v} eval {$f->(1,0,1)}; die "missing arity rejection" unless $@ =~ /expects 1 arguments|Usage:/i; die "recovery" unless $f->(42)==42; print "bounds:3,arity:1,recovery:42\\n";';

export const perlProofBoundarySha256=sha256(boundary);

/**
 * Reject missing ABIs even if the runner had all four interpreters on disk.
 *
 * @param manifest - Manifest verified against the shipped distribution.
 */
export function requireProofPerlVariants(manifest)
{
	assert.deepEqual(manifest.prebuilt.map(p=>abiKey(p.abi)).sort(),perlProofConfigs.map(expectedAbi).sort());
	for(const v of manifest.prebuilt) assert.match(manifest.files[v.path],/^[a-f0-9]{64}$/u);
}

/**
 * Exercise one forced mode and interpreter. All install, trace and relocation helpers
 * come from the candidate, not the verifier checkout.
 *
 * @param input - Candidate loader, exact package pair, interpreter, caller and record root.
 */
export async function runProofPerlInstall(input)
{
	const {load,caller,command}=input;
	const {relocatePerlConsumer}=await load("tests/helpers/perl-relocated-consumer.mjs");
	return runVerifiedPerlInstall(input,"LeanBridge::DirectProofErasure",async({root,runCopied,copiedCleanEnvironment,env})=>{
		const first=await runCopied(command,["consumer.pl"],root,env); assert.equal(first.stderr,""); assert.equal(first.stdout,"direct-proof-perl:1005\n");
		const moved=await relocatePerlConsumer({root,command,success: "direct-proof-perl",checks: 1005});
		assert.equal(moved.consumerSha256,sha256(caller));
		const extra=await runCopied(command,["-e",boundary],moved.installed,{...copiedCleanEnvironment,PERL5LIB: moved.library});
		assert.equal(extra.stderr,""); assert.equal(extra.stdout,"bounds:3,arity:1,recovery:42\n");
		return {prefix: join(moved.installed,"installed"),observation: {first: first.stdout,relocated: moved.repeatExecution,extra: extra.stdout,probe: sha256(boundary)}};
	});
}

/**
 * Install and trace exactly one component/runtime pair before calling the host-specific public consumer.
 *
 * @param input - Candidate helpers, exact archives, pinned Perl, install mode, caller and retention directory.
 * @param componentModule - Module the component distribution must actually supply.
 * @param execute - Runs and relocates the public consumer, returning its moved prefix and observation.
 */
export async function runVerifiedPerlInstall(input,componentModule,execute)
{
	const {load,configuration,command,mode,handoff,packages,caller,output}=input;
	checkPerlEvidenceModule(componentModule,{archive: input.archiveReplay===undefined?false:input.archiveReplay});
	assert.ok(perlProofConfigs.includes(configuration) && perlProofModes.includes(mode));
	const {installCpanArchive}=await load("src/release/cpan-install.mjs");
	const {readVerifiedCpanPackage}=await load("src/release/cpan-package.mjs");
	const {traceCpanInstall}=await load("src/release/cpan-install-trace.mjs");
	const {copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs");
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	const {checkedRecordPerlInstalledFiles,probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs");
	const scratch=await mkdtemp(join(tmpdir(),"lb-perl-install-")), root=join(scratch,"consumer"), prefix=join(root,"installed");
	const traces={},abis=[]; await mkdir(output,{recursive: true});
	const save=(name,value)=>writeFile(join(output,name),canonicalJson(value),{flag: "wx"});
	try
	{
		await mkdir(root); const tools=join(root,"tools"); await mkdir(tools);
		const allowed=["make","tar","gzip","sh","cp","mv","rm","chmod","mkdir","touch","true"];
		if(input.resolveComponent)
		{allowed.push("gunzip");await symlink(command,join(tools,"perl"));}
		if(mode==="build-xs") allowed.push("cc","gcc","x86_64-linux-gnu-gcc","as","ld");
		for(const t of allowed) await symlink("/usr/bin/"+t,join(tools,t));
		const environment={...copiedCleanEnvironment,PATH: tools,...mode==="build-xs" ? {CC: "/usr/bin/cc"} : {}};
		const interpreter=await probeCheckedRecordPerl(configuration,command,root);
		const resolution=input.resolveComponent?await input.resolveComponent({root,prefix,command,mode,environment,packages,handoff,module: componentModule,runCopied}):null;
		if(resolution)await save("component-only.json",resolution);
		let runtime;
		assert.deepEqual(packages.map(p=>p.role).sort(),["component","runtime"]);
		for(const role of ["runtime","component"])
		{
			const pkg=packages.find(p=>p.role===role); assert.equal(pkg.target,"cpan"); assert.equal(pkg.artifacts.length,1);
			const [a]=pkg.artifacts, archive=join(handoff,a.path); assert.equal(sha256(await readFile(archive)),a.sha256);
			const inspection=join(root,"inspect"); await mkdir(inspection);
			await runCopied("/usr/bin/tar",["--use-compress-program=/usr/bin/gzip","-xf",archive,"-C",inspection],root);
			const dirs=await readdir(inspection); assert.deepEqual(dirs,[pkg.name+"-"+pkg.version]);
			const packageRoot=join(inspection,dirs[0]), {manifest}=await readVerifiedCpanPackage(packageRoot);
			assert.equal(manifest.module,role==="component" ? componentModule : "LeanBridge::Runtime");
			assert.equal(manifest.nativeRuntimeIdentity,pkg.runtimeIdentity); requireProofPerlVariants(manifest);
			if(role==="runtime") runtime=manifest;
			assert.equal(manifest.runtimeIdentity,runtime.runtimeIdentity);
			assert.equal(manifest.nativeRuntimeIdentity,runtime.nativeRuntimeIdentity);
			assert.deepEqual(pkg.requires,role==="runtime" ? [] : [{ecosystem: "cpan",name: runtime.distribution,version: runtime.version}]);
			if(!resolution)await installCpanArchive({archive,workingRoot: root,prefix,perl: command,mode,environment});
			const suffix=manifest.module.replaceAll("::","/")+"/install-receipt.json";
			const files=(await nativeArtifactPaths(prefix)).filter(f=>f.endsWith("/"+suffix)); assert.equal(files.length,1);
			const installRoot=join(prefix,files[0].slice(0,-suffix.length)), receipt=JSON.parse(await readFile(join(prefix,files[0])));
			const trace=await traceCpanInstall({packageRoot,installRoot});
			const observed=await runCopied(command,["-I.","-MLeanBridgeBuild","-e","print JSON::PP->new->canonical->encode(LeanBridgeBuild::abi())"],packageRoot);
			assert.deepEqual(receipt.abi,JSON.parse(observed.stdout)); assert.equal(abiKey(receipt.abi),expectedAbi(configuration));
			abis.push(receipt.abi);
			const variant=manifest.prebuilt.find(v=>canonicalJson(v.abi)===canonicalJson(receipt.abi)); assert.ok(variant);
			if(mode==="prebuilt-only") assert.equal(receipt.outputSha256,manifest.files[variant.path]);
			assert.equal(trace.operation,mode==="build-xs" ? "generated-xs-only" : "prebuilt-xs");
			assert.equal(trace.nativePayloadUnchanged,true);
			await save(role+"-install.json",receipt); await save(role+"-trace.json",trace);
			traces[role]={archive: a.sha256,receipt: sha256(canonicalJson(receipt)),trace: sha256(canonicalJson(trace)),operation: trace.operation};
			await rm(inspection,{recursive: true});
		}
		await writeFile(join(root,"consumer.pl"),caller,{flag: "wx"});
		const files=await checkedRecordPerlInstalledFiles(prefix); await save("installed-files.json",files);
		const env={...copiedCleanEnvironment,PERL5LIB: join(prefix,"lib/perl5")};
		const moved=await execute({root,env,runCopied,copiedCleanEnvironment,interpreter,abis});
		assert.deepEqual(await checkedRecordPerlInstalledFiles(moved.prefix),files);
		const row={configuration,mode,interpreter,traces,...moved.observation,caller: sha256(caller),files: sha256(canonicalJson(files)),...resolution?{resolution: sha256(canonicalJson(resolution))}:{}};
		await save("report.json",row); return row;
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
}
