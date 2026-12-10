/** @file Exercise the public native callback consumers using the original CI archives and unmodified package metadata. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,stat} from "node:fs/promises";
import {join,resolve} from "node:path";
import {callbackBytes,callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
import {callbackMovePins,callbackMoveVerdict} from "./lib/candidate-callback-sdk-verdict.mjs";

const [folder,...extra]=process.argv.slice(2);assert.ok(folder&&!extra.length,"Expected original ZIP directory; report goes to stdout");
const root=resolve(folder),sources={},rows={},trials={};
const version=(bin,args)=>execFileSync(bin,args,{encoding: "utf8",env: {PATH: "/usr/bin:/bin",LC_ALL: "C"}}).trim().split("\n")[0];
const host={libc: version("getconf",["GNU_LIBC_VERSION"]),cc: version("cc",["--version"]),cpp: version("c++",["--version"]),cmake: version("cmake",["--version"]),pkgConfig: version("pkg-config",["--version"])};
assert.ok(/^glibc 2\.(\d+)$/u.test(host.libc)&&Number(host.libc.split(".")[1])>=38,"Use the documented glibc 2.38+ host");
for(const [suite,pin] of Object.entries(callbackMovePins))
{
	const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/c-family-"+suite+".json",import.meta.url));assert.equal(callbackBytes(raw),pin);
	const source=JSON.parse(raw);sources[suite]=pin;rows[suite]=source;trials[suite]={};
	const zip=join(root,suite+".zip");assert.equal((await stat(zip)).size,source.hosted.bytes);assert.equal("sha256:"+await deploymentFileHash(zip),source.hosted.digest);
	const member=(name,digest)=>{
		const bytes=execFileSync("/usr/bin/unzip",["-p",zip,name],{maxBuffer: 64<<20});
		assert.equal(callbackBytes(bytes),digest,name);return bytes;
	};
	for(const r of source.rows)
	{
		const id=r.profile+"/"+r.path;let caller;
		for(const pass of ["first","second"])
		{
			const base=pass+"/"+r.path+"/",p=JSON.parse(member(base+"handoff/package-set-receipt.json",r.receipt));
			assert.equal(p.source.treeSha256,r.sourceTree);assert.equal(p.packages.length,1);
			assert.deepEqual(p.packages[0].artifacts,[r.archive]);assert.equal(p.packages[0].runtimeIdentity,r.runtime);
			caller=member(base+r.profile+"-caller."+r.profile,r.caller);
			const t=JSON.parse(member(base+r.profile+"-relocation.json",source.originals[pass].relocations[id]));
			assert.equal(t.source,r.caller);assert.equal(t.runs.length,2);
			for(const v of t.runs)
			{assert.equal(callbackBytes(v.stdout),r.stdout);assert.deepEqual(v.libraries,r.libraries);}
		}
		const archive=member("first/"+r.path+"/handoff/"+r.archive.path,r.archive.sha256);
		const trial=await callbackSdkMove(r,archive,caller);trials[suite][r.path]=trial;
		console.error([suite,r.path,trial.installed.pkg.status,trial.installed.config.status,trial.relocated.pkg.status,trial.relocated.config.status].join(" "));
	}
}
const report={schemaVersion: 1,scope: "native-callback-sdk-default-moves",candidate: Object.values(rows)[0].candidate,host,sources,trials};
const result=callbackMoveVerdict(report,rows);
console.log(JSON.stringify(report,null,2));if(result.status!=="passed")process.exitCode=2;
