/** @file Reconcile two named fields with exact installed callers, package declarations and both verified builds. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename,join } from "node:path";
import { pathToFileURL } from "node:url";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { archiveDigest } from "./lib/candidate-oracle-handoff.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { checkPayloadFieldSource,checkPayloadFieldTypes,payloadFieldBase,payloadHosts } from "./lib/candidate-structured-payload-fields.mjs";

const [checkout,out,...zips]=process.argv.slice(2); assert.equal(zips.length,Object.keys(payloadHosts).length,"Expected checkout, new output filename, then JVM structured, NuGet and Cargo original ZIPs");
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").trim(),"");
assert.equal(git("rev-parse","HEAD").trim(),corpusCandidate); clean();
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir)),ledger=JSON.parse(read("ledger"));
const source=f=>git("show",corpusCandidate+":tests/fixtures/"+f),src=f=>source("structured-callable-consumers/"+f);
const lean=source("onboarding/structured-callables/Structured.lean");
assert.ok(lean.includes("structure Payload where\n  text : String\n  rows : Array (Option String)\n  count : Nat\n"));
assert.ok(lean.includes("def callRecord (value : Payload) (callback : Payload → Payload) := callback value"));
const {jvmStructuredCallableConsumer}=await import(pathToFileURL(join(cwd,"tests/helpers/jvm-structured-callable-fixture.mjs")));
const inputs={java: jvmStructuredCallableConsumer("java"),kotlin: jvmStructuredCallableConsumer("kotlin"),dotnet: src("dotnet.cs"),rust: src("rust.rs")};
const first="first",bases={}; let n=0;
for(const [key,hosts] of Object.entries(payloadHosts))
{
	const base=payloadFieldBase(key,ledger,read),zip=await realpath(zips[n++]),digest=await archiveDigest(zip);
	assert.equal(digest,base.hosted.artifact.sha256);
	const entry=p=>execFileSync("unzip",["-p",zip,"structured-callables/"+p],{maxBuffer: 90<<20});
	const scratch=await mkdtemp(join(tmpdir(),"lb-payload-fields-"));
	try
	{
		const routes=[]; for(const row of base.results["structured-callables"])
		{
			const a=(row.artifacts??[row.archive])[0],bytes=entry(first+"/"+row.path+"/handoff/"+a.path);
			assert.equal(bytes.length,a.bytes); assert.equal(sha256(bytes),a.sha256);
			const pkg=join(scratch,row.path+"-"+basename(a.path)); await writeFile(pkg,bytes,{flag: "wx"});
			const jvm=key==="jvm-structured-corpus",rust=key==="cargo-corpus",ns=jvm ? "META-INF/lean-bridge/" : "lean-bridge/";
			const member=p=>rust ? execFileSync("tar",["-xzOf",pkg,basename(a.path,".crate")+"/"+p],{maxBuffer: 6<<20}) : execFileSync("unzip",["-p",pkg,p],{maxBuffer: 6<<20});
			const modelBytes=member(ns+"component/model.json"),model=JSON.parse(modelBytes),ir=model.bindingIr;
			assert.equal(sha256(modelBytes),row.model); assert.equal(hashBindingIr(ir),row.bindingIr); assert.equal(model.bindingIrSha256,row.bindingIr);
			assert.deepEqual(JSON.parse(member(ns+"component/binding-ir.json")),ir); const contract=checkPayloadFieldTypes(ir),callers={};
			for(const pass of ["first","second"])
			{
				assert.deepEqual(entry(pass+"/"+row.path+"/model.json"),modelBytes);
				assert.equal(sha256(entry(pass+"/"+row.path+"/handoff/package-set-receipt.json")),row.receipt);
				const report=entry(pass+"/report.json"); assert.equal(sha256(report),base.originals["structured-callables"][pass].report);
				assert.equal(sha256(entry(pass+"/run.tap")),base.originals["structured-callables"][pass].tap);
				const actual=JSON.parse(report).reports.filter(r=>r.path===row.path);
				assert.deepEqual(actual.map(x=>x.profile),hosts);
				for(const installed of actual)
				{
					const host=installed.profile,w=row.callers?.find(c=>c.profile===host)??row.facts;
					const checked=checkPayloadFieldSource(host,inputs[host],host==="dotnet" ? src("dotnet-values.cs") : "");
					assert.equal(checked.source,w.source??w.caller); assert.ok(w.checks>1000);
					assert.equal(installed.modelSha256,row.model); assert.equal(installed.receiptSha256,row.receipt);
					assert.equal(installed.packages[0].artifacts[0].sha256,a.sha256);
					let declaration;
					if(jvm)
					{
						assert.equal(installed.jvm.consumerSourceSha256,checked.source); assert.equal(installed.checks,w.checks);
						const name="org.leanbridge.structured."+(host==="kotlin" ? "kotlin." : "")+"Payload";
						if(pass==="first")
						{
							const api=execFileSync("javap",["-public","-classpath",pkg,name],{encoding: "utf8"});
							for(const [t,k] of [["java.lang.String","text"],["java.math.BigInteger","count"]])
								assert.ok(api.includes(t+" "+k+(host==="java" ? "()" : ";")),name+"."+k);
						}
						declaration=sha256(member(name.replaceAll(".","/")+".class"));
					}
					else if(rust)
					{
						assert.equal(installed.consumerSha256,checked.source); assert.equal(installed.checks,w.checks);
						const rs=member("src/lib.rs"); const rec=rs.toString().match(/#\[derive\(Clone, Debug, PartialEq\)\]\npub struct Payload \{[^}]+\}/u)?.[0];
						assert.ok(rec?.includes("pub text: String,") && rec.includes("pub count: BigUint,")); declaration=sha256(rs);
					}
					else
					{
						const installation=installed.installation;
						assert.equal(installed.sourceRemovedBeforeInstallation,true);
						assert.equal(installation.valuesSourceSha256,checked.values);
						assert.equal(installation.public.checks,w.checks); assert.equal(checked.values,w.values);
						declaration=sha256(member("lib/net8.0/LeanBridge.Structured.dll"));
						assert.equal(declaration,w.assembly); assert.equal(installation.deployment["LeanBridge.Structured.dll"].sha256,declaration);
					}
					const fact={...checked,checks: w.checks,declaration}; if(callers[host]) assert.deepEqual(fact,callers[host]); else callers[host]=fact;
				}
			}
			routes.push({path: row.path,model: row.model,binding: row.bindingIr,receipt: row.receipt,archive: a.sha256,contract,callers});
		}
		bases[key]={receipt: sha256(read(key)),upload: base.hosted.artifact.id,zip: digest,routes};
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
}
clean(); const compact=canonicalJson({schemaVersion: 1,scope: "installed-structured-payload-fields",candidate: corpusCandidate,lean: sha256(lean),bases});
await writeFile(out,compact,{flag: "wx"}); console.log("Structured payload fields: "+sha256(compact));
