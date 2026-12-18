/** @file A stock, offline Perl application. The only installed dependency requested is the public component. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,rename,rm,symlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {traceCpanInstall} from "../src/release/cpan-install-trace.mjs";
import {checkedRecordPerlInstalledFiles,probeCheckedRecordPerl} from "../tests/helpers/checked-record-perl-install.mjs";
import {copiedCleanEnvironment,runCopied} from "../tests/helpers/copied-fixture-install.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {checkProofPerlTrace} from "./lib/candidate-perl-proof-install-check.mjs";
const [handoff,command,configuration,sourcePin,...modes]=process.argv.slice(2),source=await readFile(join(handoff,"source.json"));
const recursive=modes[0]==="--recursive";if(recursive)modes.shift();
assert.equal(sha256(source),sourcePin);assert.deepEqual(modes,["prebuilt-only","build-xs"]);
const s=JSON.parse(source),module=recursive?"LeanBridge::Recursive":"LeanBridge::OwnedCheckedRecords",hash=o=>sha256(canonicalJson(o)),caller=await readFile(join(handoff,"consumer.pl"));
if(recursive)assert.equal(s.caller,"3bb8d3c1ac8f4477194d3062a38b83305b750a50ddb3fdbca6dc10b3fb86c4f3");
assert.equal(sha256(caller),s.caller);const rows=[];
for(const mode of modes)
{
	const root=await mkdtemp("/tmp/lb-owned-cpan-app-");
	try
	{
		const app=join(root,"app"),tools=join(root,"tools"),prefix=join(app,"prefix");await mkdir(app);await mkdir(tools);
		const interpreter=await probeCheckedRecordPerl(configuration,command,app),{identity}=interpreter;
		const programs=["make","tar","gzip","sh","cp","mv","rm","chmod","mkdir","touch","true","uname","ls",...mode==="build-xs"?["cc","gcc","x86_64-linux-gnu-gcc","as","ld"]:[]];
		for(const n of programs)await symlink("/usr/bin/"+n,join(tools,n));
		const env={...copiedCleanEnvironment,PATH: tools,MAKEFLAGS: "-j1",...mode==="build-xs"?{CC: "/usr/bin/cc",LD: "/usr/bin/cc"}:{LD: "/unavailable/ld"}};
		const resolution=await resolveCpanComponent({root,prefix,command,mode,environment: env,packages: s.packages,handoff,module,runCopied});
		await rm(tools,{recursive: true});const traces={},lib=join(prefix,"lib/perl5",identity.archname),files=await checkedRecordPerlInstalledFiles(prefix);
		for(const p of s.packages)
		{
			const [a]=p.artifacts,dist=p.name+"-"+p.version,tar=n=>execFileSync("tar",["-xzOf",join(handoff,a.path),dist+"/"+n]);
			const raw=tar("lean-bridge-package.json"),manifest=JSON.parse(raw),relative=manifest.module.replaceAll("::","/"),dir=join(root,p.role);
			assert.equal(manifest.module,p.role==="runtime"?"LeanBridge::Runtime":module);await mkdir(dir);
			await writeFile(join(dir,"lean-bridge-package.json"),raw);let ownedRecordLoader;
			if(p.role==="component"&&!recursive)
			{
				ownedRecordLoader=tar("lib/"+relative+".pm");await mkdir(join(dir,"lib/LeanBridge"),{recursive: true});await writeFile(join(dir,"lib/"+relative+".pm"),ownedRecordLoader);
			}
			const installation=JSON.parse(await readFile(join(lib,relative,"install-receipt.json")));
			const trace=await traceCpanInstall({packageRoot: dir,installRoot: lib});checkProofPerlTrace({manifest,installation,trace,files,identity,mode,ownedRecordLoader});
			const variant=manifest.prebuilt.find(v=>canonicalJson(v.abi)===canonicalJson(installation.abi));assert.ok(variant);
			if(recursive)assert.equal(variant.abiKey,s.abis[configuration]);
			else if(p.role==="component")
			{assert.equal(variant.abiKey,s.images[configuration].abi);assert.equal(manifest.files[variant.path],s.images[configuration].elf);}
			traces[p.role]={archive: a.sha256,manifest: hash(manifest),operation: trace.operation,prebuilt: manifest.files[variant.path],xs: installation.outputSha256,abi: variant.abiKey,trace: hash(trace)};
			await rm(dir,{recursive: true});
		}
		await writeFile(join(app,"consumer.pl"),caller);
		const exercise=async dir=>{
			const libs=join(dir,"prefix/lib/perl5"),env={...copiedCleanEnvironment,PERL5LIB: libs,LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"};
			const call=async args=>{const r=await runCopied(command,args,dir,env);assert.equal(r.stderr,"");return JSON.parse(r.stdout);};
			const entry=module.replaceAll("::","/")+".pm",paths=await call(["-M"+module,"-MJSON::PP","-e","print JSON::PP->new->encode({map {$_=>$INC{$_}} qw(LeanBridge/Runtime.pm "+entry+")})"]);
			const modules={};for(const [n,p] of Object.entries(paths))
			{assert.ok(p.startsWith(libs+"/")&&p.endsWith("/"+n));modules[n]=sha256(await readFile(p));}
			const result=await call(["consumer.pl"]);assert.deepEqual(result,s.observations[configuration+"/"+mode]);return {modules,result};
		};
		const installed=await exercise(app),moved=join(root,"moved application");await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});
		const relocated=await exercise(moved);assert.deepEqual(installed,relocated);assert.deepEqual(await checkedRecordPerlInstalledFiles(join(moved,"prefix")),files);
		rows.push({mode,interpreter,resolution,traces,files: hash(files),installed,relocated});
	}finally
	{await rm(root,{recursive: true});}
}
console.log(canonicalJson({route: s.route,sourcePin,caller: s.caller,configuration,rows}));
