/** @file Replay Payload.rows from the previously authenticated structured JVM run without rebuilding Lean. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp,open,realpath,rm,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { checkJvmArrayField,jvmFieldHosts } from "./lib/candidate-jvm-array-field.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { archiveDigest } from "./lib/candidate-oracle-handoff.mjs";
import { addPayloadFieldCells,payloadFieldBase } from "./lib/candidate-structured-payload-fields.mjs";

const [checkout,original,out,...other]=process.argv.slice(2);assert.ok(out && !other.length,"Expected candidate checkout, original JVM ZIP, new receipt filename");
const cwd=await realpath(checkout),zip=await realpath(original),git=(...xs)=>execFileSync("git",xs,{cwd,encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git("rev-parse","HEAD"),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
const ledger=JSON.parse(read("ledger"));assert.equal(addPayloadFieldCells(new Map(),ledger,read),16);
const key="jvm-structured-corpus",base=payloadFieldBase(key,ledger,read),parent=JSON.parse(read("structured-payload-fields")).bases[key];
assert.equal(await archiveDigest(zip),parent.zip);
const {jvmStructuredCallableConsumer}=await import(pathToFileURL(join(cwd,"tests/helpers/jvm-structured-callable-fixture.mjs")));
const member=(file,k)=>execFileSync("unzip",["-p",file,k],{maxBuffer: 6<<20});
const routes=[];let field;
for(const [i,r] of base.results["structured-callables"].entries())
{
	const b=parent.routes[i],a=r.artifacts[0];assert.equal(a.sha256,b.archive);assert.equal(a.path,"archives/structured-1.0.0.jar");
	const space=await statfs(tmpdir());assert.ok(space.bsize*space.bavail>a.bytes+(64<<20),"Need room for one JAR");
	const scratch=await mkdtemp(join(tmpdir(),"lb-jvm-array-field-")),jar=join(scratch,"package.jar");
	try
	{
		const fd=await open(jar,"wx");
		try
		{
			execFileSync("unzip",["-p",zip,"structured-callables/first/"+r.path+"/handoff/"+a.path],{stdio: ["ignore",fd.fd,"pipe"]});
		}
		finally
		{ await fd.close(); }
		assert.equal(await archiveDigest(jar),a.sha256);
		const raw=member(jar,"META-INF/lean-bridge/component/model.json"),model=JSON.parse(raw),ir=model.bindingIr;
		assert.equal(sha256(raw),r.model);assert.equal(hashBindingIr(ir),r.bindingIr);assert.deepEqual(JSON.parse(member(jar,"META-INF/lean-bridge/component/binding-ir.json")),ir);
		for(const pass of ["first","second"])
		{
			const p="structured-callables/"+pass+"/";assert.equal(sha256(member(zip,p+r.path+"/handoff/package-set-receipt.json")),r.receipt);
			assert.equal(sha256(member(zip,p+"run.tap")),base.originals["structured-callables"][pass].tap);
			const report=member(zip,p+"report.json");assert.equal(sha256(report),base.originals["structured-callables"][pass].report);
			const installed=JSON.parse(report).reports.filter(v=>v.path===r.path);assert.deepEqual(installed.map(v=>v.profile),jvmFieldHosts);
			for(const v of installed)
			{
				const c=b.callers[v.profile];assert.deepEqual([v.jvm.consumerSourceSha256,v.checks,v.modelSha256,v.receiptSha256,v.packages[0].artifacts[0].sha256],[c.source,c.checks,r.model,r.receipt,a.sha256]);
			}
		}
		const callers={};
		for(const host of jvmFieldHosts)
		{
			const c=b.callers[host],source=jvmStructuredCallableConsumer(host);assert.equal(sha256(source),c.source);
			const name="org.leanbridge.structured."+(host==="java" ? "" : "kotlin.")+"Payload";
			assert.equal(sha256(member(jar,name.replaceAll(".","/")+".class")),c.declaration);
			const api=execFileSync("javap",["-public","-classpath",jar,name],{encoding: "utf8"});
			callers[host]={...c,api: checkJvmArrayField(ir,host,source,api)};
		}
		const rec=ir.types.find(t=>t.id==="lean:Structured.Payload"),f=rec.fields.find(x=>x.name==="rows");
		const contract={record: rec.id,name: f.name,type: f.type};if(field) assert.deepEqual(field,contract);else field=contract;
		routes.push({path: r.path,archive: a.sha256,receipt: r.receipt,model: r.model,binding: r.bindingIr,callers});
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
}
clean();const bytes=canonicalJson({schemaVersion: 1,scope: "installed-jvm-array-field",candidate: corpusCandidate,parent: ledger.structuredPayloadFields.sha256,zip: parent.zip,upload: parent.upload,field,routes});
await writeFile(out,bytes,{flag: "wx"});console.log("JVM rows field: "+sha256(bytes));
