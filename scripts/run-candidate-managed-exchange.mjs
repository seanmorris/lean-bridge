/** @file Build exact Ticket exchange handoffs; downstream clients consume only the retained package set. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {checkTicketTap} from "./lib/stock-ticket-tap.mjs";

import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPortableTicketAuthor} from "./lib/repaired-portable-ticket-inputs.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,stage,dest,...other]=successor||args[0]==="--frozen"?args.slice(1):args,clients={
	jvm: ["jvm-function-fields-installed","Java and Kotlin clients retain, repack and return functions from installed Maven packages","JVM"]
	, dotnet: ["dotnet-application-installed","both NuGet author routes forward application delegates and exchange distinct Tickets","DOTNET"]
	, php: ["php-application-installed","ordinary and reviewed Composer consumers forward application functions and exchange Tickets","PHP"]
};
const portable=["portable-build","--portable-preflight"].includes(stage),preflight=["--preflight","--portable-preflight"].includes(stage);
assert.ok(checkout && !other.length && (preflight?!dest:dest && ["build","portable-build",...Object.keys(clients)].includes(stage)));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),helper=s=>load("tests/helpers/"+s+".mjs");
const {prepareStagedQuoteProject,checkApplicationFunctionPositions,checkTicketExchangePositions}=await helper("staged-quote-project");
const {retainPackageSetEvidence}=await helper("package-set"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),json=async p=>JSON.parse(await readFile(p));
const names=portable?["cargo","pypi","rubygems"]:["maven","nuget","php-native"],routes=["ordinary","reviewed"],fixture={hostFunctions: true,ticketExchange: true};
const sources=portable?["pass-application-quote.lean","exchange-ticket.lean",...["py","rb","rs"].flatMap(ext=>["tariff-application-function."+ext,"tariff-incoming-observer."+ext]),"tariff-ticket-application.py","tariff-ticket-application.rb"].map(s=>"structured-types/"+s):["jvm-tasks/Observe.java",...["JavaApplication.java","KotlinApplication.kt","Ownership.java"].map(s=>"jvm-tariff/"+s),...["tariff-application.cs","tariff-incoming-observer.cs","tariff-application.php","tariff-application-observer.php","pass-application-quote.lean","exchange-ticket.lean"].map(s=>"structured-types/"+s)];
const helpers=portable?["native-incoming-consumers","type-corpus-rust","python-wheel-install"]:Object.values(clients).map(([s])=>s).concat("managed-application-packages");
const inputs={};for(const f of [...sources.map(s=>"tests/fixtures/"+s),...helpers.map(s=>"tests/helpers/"+s+".mjs"),"tests/helpers/staged-quote-project.mjs"])
{const b=git("show",candidate+":"+f);assert.deepEqual(await readFile(join(cwd,f)),b);inputs[f]=sha256(b);}
const hash=o=>sha256(canonicalJson(o)),save=(p,o)=>writeFile(p,canonicalJson(o),{flag: "wx"}),out=dest&&resolve(dest),verifier=process.env.GITHUB_SHA;
if(dest) assert.match(verifier,/^[0-9a-f]{40}$/u);
if(stage==="build" || portable || preflight)
{
	const pre=preflight,observed={};
	if(!pre)
	{await mkdir(out);await mkdir(join(out,"packages"));await mkdir(join(out,"metadata"));if(portable) await mkdir(join(out,"vendor"));}
	for(const route of routes)
	{
		const checks=[];
		for(const pass of pre?["first"]:["first","second"])
		{
			const scratch=await mkdtemp(join(tmpdir(),"lb-ticket-exchange-"));
			try
			{
				const projectRoot=join(scratch,"author"),outputRoot=join(scratch,"release");
				await prepareStagedQuoteProject(projectRoot,route,names,fixture);
				const src=sha256(await readFile(join(projectRoot,"Owned.lean")));assert.equal(src,"a758f8e7a4210d99fe965aa06c4b42006df3c087c70f2bde8d0e1403c30a98fb");
				const tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256;
				if(repair&&portable)checkPortableTicketAuthor(route,tree,inputs);
				if(route==="reviewed")
				{const ir=await json(join(projectRoot,"api.binding-ir.json"));checkApplicationFunctionPositions(ir);checkTicketExchangePositions(ir);}
				if(pre)
				{console.log(route+" author "+tree);continue;}
				console.log(route+"/"+pass+": build three exact package targets");
				await buildCanonicalProject({projectRoot,outputRoot,targets: names,environment: process.env,cache: {policy: "off",directory: null}});
				const modelPath=join(outputRoot,"native/component/model.json"),model=await json(modelPath);
				checkApplicationFunctionPositions(model.bindingIr);checkTicketExchangePositions(model.bindingIr);assert.equal(model.sourceIdentity.sourceTreeSha256,tree);
				const keep=pass==="first",handoff=keep?join(out,"packages",route):join(scratch,"handoff");
				const {receipt,receiptSha256}=await retainPackageSetEvidence(outputRoot,handoff);assert.equal(receipt.source.treeSha256,tree);
				assert.deepEqual(receipt.packages.map(p=>p.target).sort(),names);const runtime=receipt.packages[0].runtimeIdentity;
				assert.ok(receipt.packages.every(p=>p.role==="component" && p.runtimeIdentity===runtime));
				const facts={tree,src,model: hash(model),binding: model.bindingIrSha256,runtime,receiptSha256,packages: receipt.packages};
				if(portable)
				{
					const {prepareRustCorpusDependencies}=await helper("type-corpus-rust");
					const vendor=keep?join(out,"vendor",route):join(scratch,"verification-vendor");await mkdir(vendor);
					const deps=await prepareRustCorpusDependencies({rustRoot: join(outputRoot,"native/rust"),directory: scratch,handoff: vendor,environment: process.env});
					await save(join(vendor,"dependencies.json"),deps);facts.vendor={lock: deps.lockSha256,archive: deps.sha256,metadata: hash(deps)};
				}
				if(keep)
				{
					const dir=join(out,"metadata",route);await mkdir(dir);await copyFile(modelPath,join(dir,"model.json"));
					for(const f of ["lean-bridge.exports.json",...route==="reviewed"?["api.binding-ir.json"]:[]]) await copyFile(join(projectRoot,f),join(dir,f));
				}
				else assert.deepEqual(facts,checks[0],route+" independent package builds disagree");
				checks.push(facts);console.log(route+"/"+pass+": original release "+receiptSha256);
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
		observed[route]=checks;
	}
	if(!pre)
	{
		const [a,b]=routes.map(r=>observed[r][0]);for(const k of ["tree","model","binding","receiptSha256"]) assert.notEqual(a[k],b[k]);
		assert.equal(a.runtime,b.runtime);const record={schemaVersion: 1,candidate,verifier,inputs,observed};await save(join(out,"metadata/comparison.json"),record);
		console.log("Verified rebuilt exchange packages "+hash(record));
	}
}
else
{
	const [file,title,key]=clients[stage],folder=join(out,stage),sets=join(out,"packages"),base=await json(join(out,"metadata/comparison.json"));
	assert.deepEqual([base.schemaVersion,base.candidate,base.verifier,base.inputs],[1,candidate,verifier,inputs]);await mkdir(folder);
	const env={...process.env,["LEAN_BRIDGE_"+key+"_APPLICATION_REPLAY"]: sets,["LEAN_BRIDGE_"+key+"_APPLICATION_OUTPUT"]: folder,LEAN_BRIDGE_JVM_APPLICATION_FUNCTIONS: "1"};
	const tap=runCleanStockApplication(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","tests/helpers/"+file+".mjs"],{cwd,env,maxBuffer: 8<<20,timeout: 3600000});
	checkTicketTap(tap,title,stage==="jvm"?{
		ordinary: base.observed.ordinary[0].receiptSha256
		, reviewed: base.observed.reviewed[0].receiptSha256
		, handoffs: sets
	}:null);
	await writeFile(join(folder,"run.tap"),tap,{flag: "wx"});const reports={};
	for(const route of routes)
	{
		const {result}=await readVerifiedPackageSetReceipt({receiptPath: join(sets,route,"package-set-receipt.json")}),r=await json(join(folder,route+".json"));
		assert.equal(result.receiptSha256,base.observed[route][0].receiptSha256);assert.equal(r.receiptSha256,result.receiptSha256);assert.equal(r.route,route);
		reports[route]=hash(r);
	}
	const record={schemaVersion: 1,candidate,verifier,stage,inputs,comparison: hash(base),tap: sha256(tap),reports};
	await save(join(folder,"comparison.json"),record);console.log(stage+" verified installed exchange "+hash(record));
}
clean();
