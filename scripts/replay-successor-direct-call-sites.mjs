/** @file Recover actual direct callable signatures and lifetime calls from one authenticated successor upload. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,stat,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {callbackSubtypeHostedDigest} from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {directIdentityContract,directIdentitySource,identityRoutes} from "./lib/candidate-callable-identity.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {runStrictResolvedNpmCaller} from "./lib/candidate-ts-records.mjs";
import {downloadOwnedCandidateZip} from "./lib/owned-candidate-replay.mjs";
import {directCallSites,directCallParents,repairedDirectParents,repairedDirectFile} from "./lib/successor-direct-call-sites.mjs";
import {installSuccessorNpmByName} from "./lib/successor-npm-name-install.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const product=repair?workshopPackageProduct:successorNpmProduct,[key,checkout,out,saved,...extra]=args;assert.ok(Object.hasOwn(repair?repairedDirectParents:directCallParents,key)&&out&&!extra.length,"Expected [--repair] PARENT CHECKOUT NEW_RECEIPT [ORIGINAL_ZIP]");
const cwd=await realpath(checkout),output=resolve(out),previous=saved&&await realpath(saved);
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}),source=p=>git("show",product+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};
clean();process.chdir(cwd);
const [originalPin,...hosts]=directCallParents[key],pin=repair?repairedDirectParents[key]:originalPin,raw=await readFile(new URL("../docs/evidence/"+(repair?"package-repair-f3376a0/"+repairedDirectFile(key):"successor-c601940/"+key+"-hosted.json"),import.meta.url));
assert.equal(sha256(raw),pin);const parent=JSON.parse(raw),npm=key==="npm-corpus",perl=key==="perl-callables",base=npm?parent.documents["npm-direct-corpus"]:parent;
const constructors=source("tests/fixtures/onboarding/callables/Callables.lean");
for(const s of ["def callUInt32 (value : UInt32) (callback : UInt32 → UInt32) : UInt32 := callback value","def makeUInt32 (captured : UInt32) : Bool → UInt32 → UInt32 := fun useCaptured value => if useCaptured then captured else value"])assert.ok(constructors.includes(s));
const h=base.hosted,upload=h.artifact?.id??h.upload??h.id,digest=h.artifact?.apiDigest??h.digest,a=JSON.parse(corpusApi("artifacts/"+upload));
assert.deepEqual([a.id,a.digest,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.size_in_bytes],[upload,digest,false,h.runId??h.run,base.verifier,h.artifact?.bytes??h.bytes]);
const dir=await mkdtemp(join(tmpdir(),"lb-successor-callable-sites-"));const routes=[];
try
{
	const zip=previous??join(dir,"original.zip");
	if(!previous)
	{
		const s=await statfs(dir);assert.ok(s.bavail*s.bsize>a.size_in_bytes+256*2**20);
		await downloadOwnedCandidateZip(a,zip);
	}
	assert.equal((await stat(zip)).size,a.size_in_bytes);assert.equal("sha256:"+await callbackSubtypeHostedDigest(zip),digest);
	const entry=(...p)=>execFileSync("unzip",["-p",zip,p.join("/")],{maxBuffer: 24<<20});
	const original=perl?base.originals:(base.originals??base.passes).callables,rows=perl?base.rows:base.results.callables;
	const clients={};
	for(const host of hosts.filter(s=>s!=="node-typescript"))
	{
		let text;
		if(host==="java"||host==="kotlin")
		{
			const m=await import(pathToFileURL(join(cwd,"tests/helpers/jvm-callable-fixture.mjs")));text=m.jvmCallableConsumer(host);
			if(host==="kotlin")text=text.replace("fun main() {","fun main() {\n    checkKotlinMetadata()");
		}
		else if(host==="dotnet")
		{const m=await import(pathToFileURL(join(cwd,"tests/helpers/dotnet-callable-fixture.mjs")));text=m.dotnetCallableConsumer();}
		else text=source("tests/fixtures/callable-consumers/"+(npm?"npm.mjs":{rust: "rust.rs",ruby: "ruby.rb",perl: "perl.pl",python: "python.py"}[host]));
		clients[host]=directIdentitySource(host,text);
	}
	for(const [i,path] of identityRoutes.entries())
	{
		const row=rows[i];assert.equal(row.path,path);let first;
		for(const pass of ["first","second"])
		{
			const prefix=perl?pass:"callables/"+pass,d=npm?prefix+"/npm":prefix,report=entry(d,"report.json");
			assert.equal(sha256(report),original[pass].report);assert.equal(sha256(entry(prefix,"run.tap")),original[pass].tap);
			const receiptBytes=entry(d,path,npm?"component-package-receipt.json":"handoff/package-set-receipt.json");assert.equal(sha256(receiptBytes),row.receipt);
			const callers={};let ir;
			if(npm)
			{
				const installed=JSON.parse(report).runs[i];assert.deepEqual(installed,parent.documents["npm-report-callables"].runs[i]);assert.equal(installed.path,path);
				const receipt=JSON.parse(receiptBytes),pkg=entry(d,path,receipt.package.archive);assert.equal(sha256(pkg),row.component);
				const files=readClosedPackageTarGz(pkg,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
				const raw=files.get("metadata/binding-ir.json");assert.equal(sha256(raw),parent.documents["npm-export-positions"].results.callables[i].ir);ir=JSON.parse(raw);
				assert.equal(hashBindingIr(ir),installed.receipt.bindingIrSha256);
				const ho=join(dir,pass+"-"+path);await mkdir(ho);
				for(const [name,bytes] of [["component-package-receipt.json",receiptBytes],[receipt.package.archive,pkg],[receipt.runtime.archive,entry(d,path,receipt.runtime.archive)]])
				{
					assert.match(name,/^[A-Za-z0-9][A-Za-z0-9.+-]*$/u);await writeFile(join(ho,name),bytes,{flag: "wx"});
				}
				callers["node-typescript"]=await runStrictResolvedNpmCaller(ho,"callables",installSuccessorNpmByName,true);
				for(const [host,source] of Object.entries(clients))callers[host]={source,checks: installed.result.checks};
			}
			else
			{
				const raw=entry(d,path,"model.json");assert.equal(sha256(raw),row.model);
				ir=JSON.parse(raw).bindingIr;assert.equal(hashBindingIr(ir),row.bindingIr??row.binding);
				for(const [host,source] of Object.entries(clients))
				{
					const original=row.callers?.find(c=>c.profile===host)??row.facts;
					callers[host]=perl?{source,stdout: row.installs.map(x=>x.stdout)}:{source,checks: original.checks};
				}
			}
			const fact={path,receipt: row.receipt,binding: hashBindingIr(ir),contract: directIdentityContract(ir),callers,...npm?{component: row.component,runtime: row.runtime}:{}};
			if(pass==="first")first=fact;else assert.deepEqual(fact,first);
		}
		routes.push(first);
	}
	const result={parent: pin,product,lean: sha256(constructors),upload,digest,routes};const positions=directCallSites(key,parent,result,repair);
	clean();await writeFile(output,canonicalJson({...result,positions}),{flag: "wx"});console.log(key,positions.length,"positions");
}
finally
{await rm(dir,{recursive: true,force: true});}
