/** @file Recover only direct callable identity positions from authenticated installed corpora. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir,mkdtemp,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { callbackSubtypeHostedDigest as hashFile } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { directIdentityContract,directIdentitySource,identityBase,identitySources } from "./lib/candidate-callable-identity.mjs";
import { runStrictNpmCaller } from "./lib/candidate-ts-records.mjs";

const [checkout,out,...archives]=process.argv.slice(2),keys=Object.keys(identitySources);
assert.equal(archives.length,keys.length,"Usage: checkout output.json npm.zip maven.zip cargo.zip nuget.zip ruby.zip");
const cwd=await realpath(checkout), git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"});
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url);
const read=k=>readFileSync(new URL(k+".json",dir)),ledger=JSON.parse(read("ledger"));
assert.equal(git("rev-parse","HEAD").trim(),ledger.candidate); assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const source=p=>git("show",ledger.candidate+":"+p);
const constructors=source("tests/fixtures/onboarding/callables/Callables.lean");
assert.ok(constructors.includes("def callUInt32 (value : UInt32) (callback : UInt32 → UInt32) : UInt32 := callback value"));
assert.ok(constructors.includes("def makeUInt32 (captured : UInt32) : Bool → UInt32 → UInt32 := fun useCaptured value => if useCaptured then captured else value"));
const load=async p=>import(pathToFileURL(join(cwd,"tests/helpers/"+p+"-callable-fixture.mjs")));
const {jvmCallableConsumer}=await load("jvm"),{dotnetCallableConsumer}=await load("dotnet");
const js=source("tests/fixtures/callable-consumers/npm.mjs"), sources={
	java: jvmCallableConsumer("java")
	, kotlin: jvmCallableConsumer("kotlin").replace("fun main() {","fun main() {\n    checkKotlinMetadata()")
	, dotnet: dotnetCallableConsumer()
	, rust: source("tests/fixtures/callable-consumers/rust.rs")
	, ruby: source("tests/fixtures/callable-consumers/ruby.rb")
};
const bases={};
for(const [index,key] of keys.entries())
{
	const base=identityBase(ledger,read,key),zip=await realpath(archives[index]);
	const digest=await hashFile(zip); assert.equal(digest,base.hosted.artifact.sha256);
	const entry=path=>execFileSync("unzip",["-p",zip,path],{maxBuffer: 16<<20});
	const routes=[];
	for(const [i,row] of base.results.callables.entries())
	{
		const callers={}, artifacts=row.artifacts??[row.archive]; let binding,ir,ts=null;
		for(const pass of ["first","second"])
		{
			const prefix="callables/"+pass+"/";
			if(key==="npm-direct-corpus")
			{
				const report=entry(prefix+"npm/report.json"); assert.equal(sha256(report),base.originals.callables[pass].report);
				const installed=JSON.parse(report).runs[i]; assert.equal(installed.path,row.path); assert.deepEqual(installed.result,row.result);
				assert.deepEqual(installed.browsers.map(b=>b.engine),["chromium","firefox","webkit"]); assert.ok(row.result.checks>8000);
				for(const b of installed.browsers) assert.deepEqual(b.result,{page: row.result,worker: row.result,react: row.result});
				const folder=prefix+"npm/"+row.path+"/", receipt=entry(folder+"component-package-receipt.json"),pkg=JSON.parse(receipt);
				assert.equal(sha256(receipt),row.receipt); assert.equal(pkg.package.archive,"callables-1.0.0.tgz");
				assert.match(pkg.runtime.archive,/^lean-bridge-runtime-[a-zA-Z0-9.+-]+\.tgz$/u);
				const component=entry(folder+pkg.package.archive); assert.equal(sha256(component),row.component);
				const raw=execFileSync("tar",["-xzO","-f","-","package/metadata/binding-ir.json"],{input: component,maxBuffer: 8<<20});
				const exportsRaw=read("npm-export-positions"); assert.equal(sha256(exportsRaw),ledger.npmExportPositions.sha256);
				const exported=JSON.parse(exportsRaw).results.callables[i]; assert.equal(exported.ir,sha256(raw)); assert.equal(exported.component,row.component);
				ir=JSON.parse(raw); binding=hashBindingIr(ir);
				for(const host of identitySources[key].filter(h=>h!=="node-typescript"))
				{
					const actual=directIdentitySource(host,js); assert.equal(actual,row.consumerSha256);
					callers[host]={source: actual,checks: row.result.checks};
				}
				if(pass==="first")
				{
					const scratch=await mkdtemp(join(tmpdir(),"lb-identity-npm-"));
					try
					{
						const handoff=join(scratch,"handoff"); await mkdir(handoff);
						for(const [name,bytes] of [["component-package-receipt.json",receipt],[pkg.package.archive,component],[pkg.runtime.archive,entry(folder+pkg.runtime.archive)]])
							await writeFile(join(handoff,name),bytes,{flag: "wx"});
						ts=await runStrictNpmCaller(handoff,"callables",true);
					}
					finally
					{ await rm(scratch,{recursive: true,force: true}); }
					assert.deepEqual([ts.receiptSha256,ts.component,ts.runtime],[row.receipt,row.component,row.runtime]);
					callers["node-typescript"]={source: ts.sourceSha256,result: ts.result};
				}
			}
			else
			{
				const raw=entry(prefix+row.path+"/model.json"),model=JSON.parse(raw);
				assert.equal(sha256(raw),row.model); ir=model.bindingIr; binding=hashBindingIr(ir);
				assert.equal(binding,row.bindingIr); assert.equal(model.bindingIrSha256,binding);
				for(const host of identitySources[key])
				{
					const original=row.callers?.find(c=>c.profile===host)??row.facts;
					const actual=directIdentitySource(host,sources[host]); assert.equal(actual,original.source??original.caller);
					assert.ok(original.checks>1000); callers[host]={source: actual,checks: original.checks};
				}
			}
			const contract=directIdentityContract(ir);
			if(pass==="first") routes.push({path: row.path,binding,contract,callers,ts,receipt: row.receipt,archives: key==="npm-direct-corpus" ? [row.component,row.runtime] : artifacts.map(a=>a.sha256)});
			else assert.deepEqual([binding,contract],[routes[i].binding,routes[i].contract]);
		}
	}
	bases[key]={source: sha256(read(key)),run: base.hosted.runId,upload: base.hosted.artifact.id,zip: digest,routes};
}
const raw=canonicalJson({schemaVersion: 1,candidate: ledger.candidate,scope: "installed-direct-callable-identity",leanSource: sha256(constructors),bases});
await writeFile(out,raw,{flag: "wx"}); console.log("Checked original callable identity positions: "+sha256(raw));
