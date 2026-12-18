/** @file Execute the immutable public collections clients against named packages through stock package managers. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {namedCheckedCargo} from "./successor-portable-checked-cargo.mjs";
import {reinstallCollectionDotnet} from "./repaired-collection-dotnet.mjs";

/**
 * Reinstall one verified original package and compare the source-free public program with its actual hosted outputs.
 *
 * @param host - Selected downstream ecosystem.
 * @param row - Original collections report for a single author route.
 * @param dir - Directory containing the original handoff and optional Cargo vendor bundle.
 * @param file - Byte reader for the immutable product's original public sources.
 * @param [keepDeployment] - Include the SDK-free deployment manifest for the NuGet process audit.
 */
export async function reinstallCollectionClient(host,row,dir,file,keepDeployment=false)
{
	assert.equal(host,row.host);const handoff=join(dir,"handoff");
	if(host==="dotnet")return reinstallCollectionDotnet(row,join(handoff,row.archive.path),file("tests/fixtures/collection-consumers/dotnet.cs"),keepDeployment);
	assert.equal(keepDeployment,false,"Only NuGet has a deployment manifest");
	if(host==="python"||host==="ruby")
	{
		const py=host==="python",wrap=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");
		assert.ok(Array.isArray(wrap)&&wrap.every(v=>typeof v==="string")&&(!wrap.length||isAbsolute(wrap[0])));
		const script=fileURLToPath(new URL("../reinstall-collection-scripted-host.mjs",import.meta.url)),source=file("tests/fixtures/collection-consumers/"+host+"."+(py?"py":"rb")).toString();
		const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_PYTHON_TYPING_WHEELS"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
		const commands=py?JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS):[process.env.LEAN_BRIDGE_RUBY];
		assert.equal(commands.length,py?2:1);assert.ok(commands.every(isAbsolute));
		return (py?[["3.11.18",commands[0],"4.6.0"],["3.11.18",commands[0],"4.16.0"],["3.12.16",commands[1],"4.16.0"]]:[["3.3.12",commands[0],process.env.LEAN_BRIDGE_GEM]]).map(([v,cmd,arg],index)=>{
			const [exe,...args]=[...wrap,process.execPath,script,dir,host,v,cmd,arg];return JSON.parse(runCleanStockApplication(exe,args,{env,input: JSON.stringify({row,source,index}),timeout: 360000,maxBuffer: 1<<20}));
		});
	}
	assert.equal(host,"rust");
	const source=file("tests/fixtures/collection-consumers/rust.rs"),[calls]=row.calls;assert.equal(sha256(source),calls.source);
	const guide=file("docs/consume/rust.md").toString().split("### Arrays and records\n")[1].split("\n### ")[0],bounds=guide.match(/```rust\n([^]*?)\n```/u)[1]+"\n";
	const {packages}=JSON.parse(await readFile(join(handoff,"package-set-receipt.json")));assert.equal(packages.length,1);const [pkg]=packages;
	assert.deepEqual([pkg.name,pkg.artifacts,pkg.runtimeIdentity],["collections-api",[row.archive],row.runtime]);
	const record=JSON.parse(await readFile(join(dir,"vendor.json")));assert.equal(record.archive,"rust-dependencies.tar.gz");
	const env={LEAN_BRIDGE_RUSTC: process.env.LEAN_BRIDGE_RUSTC,LEAN_BRIDGE_CARGO: process.env.LEAN_BRIDGE_CARGO};
	const version=k=>execFileSync(env["LEAN_BRIDGE_"+k],["--version"],{encoding: "utf8"}).trim(),cargo=version("CARGO"),rustc=version("RUSTC");
	assert.equal(rustc,calls.version);assert.match(cargo,/^cargo 1\.90\.0 /u);
	const expected=["collections-rust-ok",calls.checks,calls.calls,calls.rejected].join(":")+"\n";
	const check=(a,b)=>{assert.deepEqual([a.stdout,a.stderr,b.stdout,b.stderr],[expected,"","[1, 2, 3]\n42\n",""]);return [a.stdout,b.stdout];};
	const root=await mkdtemp(join(tmpdir(),"lb-collections-cargo-"));
	try
	{
		const trace=await namedCheckedCargo({root,handoff,pkg,source,bounds,env,deps: {record,path: join(dir,record.archive)},check});
		assert.deepEqual([trace.archive,trace.inner,trace.registry],[row.archive.sha256,row.inner,record.sha256]);return {...trace,rustc,cargo};
	}
	finally
	{await rm(root,{recursive: true});}
}
