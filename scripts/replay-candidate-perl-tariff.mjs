/** @file Reconstruct source, authenticate both installed distributions and replay all 64 original XS traces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {perlDirectTicketContract,perlTariffProducer,repairedPerlTariffProducer,successorPerlTariffPositions} from "./lib/successor-perl-tariff.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPerlTariffBuilds,compareTariffInstall,repairedTariffPositions} from "./lib/repaired-perl-tariff.mjs";
import {runTariffConsumer} from "./lib/repaired-perl-corpus-worker.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {perlTariffClients,perlTariffModule,perlTariffSites,checkTariffRuntime,tariffOptions,tariffHash} from "./lib/candidate-perl-tariff.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,destination,...rest]=successor?args.slice(3):args;assert.ok(checkout&&destination&&!rest.length);
const out=resolve(destination),cwd=await realpath(checkout);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",candidate+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=f=>import(pathToFileURL(join(cwd,f)).href),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {prepareStagedQuoteProject,checkStagedQuoteIdentities}=await load("tests/helpers/staged-quote-project.mjs");
const clients=perlTariffClients(get),caller=sha256(clients["tariff-fields.pl"]),passes=["first","second"],routes=["ordinary","reviewed"];
const lane={
	tag: "perl-tariff"
	, run: 48329192092
	, job: 148392605689
	, verifier: "04d252d24fd45aea33ef1247523b407c6b0b4e8d"
	, workflow: "candidate-perl-tariff.yml"
	, title: "Run installed Tariff functions and Ticket exchanges on four Perl ABIs"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check immutable inputs and install pinned Lean","Verify or build four version and threading combinations"]
	, execution: "Build twice and run the four original Perl applications before and after relocation"};
if(successor)Object.assign(lane,{tag: "unified-perl-tariff",artifactStem: "perl-tariff",artifactProduct: candidate,run: Number(args[1]),job: Number(args[2]),verifier: perlTariffProducer,title: "Stock CPAN Tariff functions and Ticket exchanges on four successor Perl ABIs"});
if(repair)Object.assign(lane,{tag: "repaired-perl-tariff",verifier: repairedPerlTariffProducer,title: "Install repaired Tariff through stock CPAN on four Perl ABIs"});
assert.ok([lane.run,lane.job].every(n=>Number.isSafeInteger(n)&&n>0));
const authors={};
for(const route of routes)
{
	const scratch=await mkdtemp(join(tmpdir(),"cpan-tariff-replay-"));
	try
	{
		const dir=join(scratch,"project");await prepareStagedQuoteProject(dir,route,"cpan",tariffOptions);
		const review=route==="reviewed"?await readFile(join(dir,"api.binding-ir.json")):null;
		if(review)
		{perlTariffSites(JSON.parse(review));if(successor)perlDirectTicketContract(JSON.parse(review),clients["tariff-application.pl"].toString());}
		authors[route]={tree: (await inspectLeanProject(dir)).sourceTreeSha256,lean: sha256(await readFile(join(dir,"Owned.lean"))),config: sha256(await readFile(join(dir,"lean-bridge.exports.json"))),review: review?sha256(review):null};
	}finally
	{await rm(scratch,{recursive: true});}
}
if(destination==="--preflight")
{console.log("Reconstructed both Tariff authors and verified the five original Perl source files",tariffHash(authors));process.exit(0);}
const keys=["control",...(successor?["first"]:passes).flatMap(p=>routes.map(r=>p+"-"+r))],{uploads,pins,events,log,job,run}=namedCandidateUploads(lane,keys,k=>
	k==="control"?"Retain CPAN Tariff install traces and comparison":"Retain "+k.replace("-"," ")+" CPAN Tariff release");
if(successor)
{
	for(const a of Object.values(uploads))assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
	for(const route of routes)assert.deepEqual(job.steps.filter(s=>s.name==="Retain second "+route+" CPAN Tariff release").map(s=>s.conclusion),["skipped"]);
}
const json=async path=>{const b=await readFile(path),x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x));return x;};
const result=await withBoundedCandidateArchive(uploads.control,null,16,async control=>{
	const c=await json(join(control,"comparison.json")),paths=["comparison.json"],facts={},directTickets={},rows=new Map();
	const independent={},bins=repair?await realpath(process.env.LEAN_BRIDGE_CPAN_TOOLCHAINS):null;
	const resolver={packages: {},reports: {},tools: events.filter(e=>/^[0-9a-f]{64} {2}(?:\/usr\/bin\/cpanm|\/usr\/share\/perl5\/App\/cpanminus\/script\.pm)$/u.test(e))};
	assert.deepEqual([c.candidate,c.verifier,c.clients],[candidate,lane.verifier,Object.fromEntries(Object.entries(clients).map(([k,b])=>[k,sha256(b)]))]);
	assert.deepEqual(c.facts.first,c.facts.second);
	if(repair)
{
		checkPerlTariffBuilds(c.captures,c.facts);
		assert.deepEqual(events.filter(e=>e.startsWith("Tariff captured ")),c.captures.map(v=>["Tariff captured",v.pass,v.route,tariffHash(v)].join(" ")));
}
	for(const key of keys.slice(1))
{
		const [build,route]=key.split("-"),f=c.facts[build][route];
		await withBoundedCandidateArchive(uploads[key],null,200,async pack=>{
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(pack,"package-set-receipt.json")});
			assert.equal(result.receiptSha256,f.receipt);assert.equal(receipt.source.treeSha256,f.identity.tree);assert.equal(receipt.packages.length,2);
			assert.deepEqual(await nativeArtifactPaths(pack),["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
			assert.deepEqual(f.identity,authors[route]);
			const packages={};for(const p of receipt.packages)
{
				let loader;
				const inspected=await verifiedPerlDistribution(pack,p,perlTariffModule,(files,m)=>{
					if(p.role==="runtime")return;
					const parse=k=>JSON.parse(files.get(k+".json")),ir=parse("binding-ir"),model=parse("model"),native=parse("native-component");
					checkStagedQuoteIdentities(model,ir,receipt.profiles[0],route,tariffOptions);
					if(successor)directTickets[route]=perlDirectTicketContract(ir,clients["tariff-application.pl"].toString());
					assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[f.identity.tree,f.identity.config,f.identity.review]);
					assert.deepEqual(parse("binding-manifest").owned,m.ownedValues);
					assert.deepEqual([m.ownedValues.bindingIrSha256,native.bindingIrSha256,native.runtimeIdentity],[model.bindingIrSha256,model.bindingIrSha256,p.runtimeIdentity]);
					assert.equal(m.ownedValues.componentLibrary,native.library);
					const so=files.get("lib/LeanBridge/TariffQuotes/native/"+native.library);assert.deepEqual(so.subarray(0,4),Buffer.from([127,69,76,70]));
					assert.deepEqual(native.nativeLibrary,{bytes: so.length,sha256: sha256(so)});
					loader=files.get("lib/LeanBridge/TariffQuotes.pm");
					assert.deepEqual(f.detail,{sites: perlTariffSites(ir),ir: sha256(files.get("binding-ir.json")),model: sha256(files.get("model.json")),loader: sha256(loader)});
				});
				assert.deepEqual(f.packages[p.role],{archive: inspected.archive,manifest: tariffHash(inspected.manifest)});
				packages[p.role]={...inspected,tariffLoader: loader};
}
			const {runtime,component}=packages;assert.equal(component.manifest.runtimeIdentity,runtime.manifest.runtimeIdentity);
			if(successor)resolver.packages[route]=receipt.packages;
			assert.deepEqual(receipt.packages.find(p=>p.role==="component").requires,[{ecosystem: "cpan",name: runtime.manifest.distribution,version: runtime.manifest.version}]);
			for(const pass of successor?passes:[build])for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
{
				const d=[pass,route,configuration,mode].join("/"),dir=join(control,d);
				for(const n of ["runtime-install","runtime-trace","component-install","component-trace","installed-files","report"])paths.push(d+"/"+n+".json");
				const {row,abis}=await qualifyPerlTracePair({dir,configuration,mode,caller,packages});assert.deepEqual(abis[0],abis[1]);
				checkTariffRuntime(row.cold,row.interpreter.identity);assert.deepEqual(row.relocated,row.cold);
				const installation=await json(join(dir,"component-install.json"));
				assert.equal(row.cold.fields.installReceiptSha256,sha256(JSON.stringify(JSON.parse(canonicalJson(installation)))+"\n"));
				if(successor)
{
					const file=d+"/component-only.json",resolution=await json(join(control,file));paths.push(file);
					assert.equal(tariffHash(resolution),row.resolution);checkCpanResolution(resolution,receipt.packages,perlTariffModule,events);
					resolver.reports[row.resolution]=resolution;
					assert.deepEqual(events.filter(s=>s.startsWith("perl-interpreter "+configuration+" ")),["perl-interpreter "+configuration+" "+row.interpreter.executableSha256]);
}
				if(repair)
{
					const id=[route,configuration,mode].join("/");
					if(pass==="first")
{
						assert.ok(!Object.hasOwn(independent,id));independent[id]=runTariffConsumer(cwd,pack,configuration,mode,bins,f.receipt);
}
					compareTariffInstall(independent[id],row,receipt.packages,f.receipt);
}
				assert.ok(!rows.has(d));rows.set(d,{pass,route,configuration,mode,interpreter: row.interpreter.executableSha256,files: row.files,traces: row.traces,execution: tariffHash(row.cold),report: tariffHash(row),...successor?{resolution: row.resolution}:{},...repair?{observed: row.cold,identity: row.interpreter.identity}:{}});
}
		});facts[route]=f;
		console.log("Verified "+key+" CPAN Tariff archives and their installed applications");
}
	const observations=[],checks=[];
	for(const pass of passes)for(const route of routes)
{
		const all=[];for(const cfg of perlProofConfigs)for(const mode of perlProofModes)
{
			const row=rows.get([pass,route,cfg,mode].join("/"));observations.push(row);all.push(row.report);checks.push(pass+"/"+route+" "+cfg+" "+mode);
}
		assert.deepEqual(all,c.installs[pass][route]);
}
	const comparison=tariffHash(c);checks.push("Verified two CPAN Tariff releases and all 32 installed applications: "+comparison);
	assert.deepEqual(events.filter(s=>/^(first|second)\/(ordinary|reviewed) 5\.|^Verified two CPAN Tariff releases/u.test(s)),checks);
	assert.deepEqual(await nativeArtifactPaths(control),paths.sort());
	if(repair)assert.equal(Object.keys(independent).length,16);
	return {comparison,facts,observations,clients: c.clients,...successor?{resolver,directTickets}:{},...repair?{captures: c.captures,independent}:{}};
});
const record={
	schemaVersion: 1
	, scope: repair?"repaired-stock-cpan-tariff":successor?"successor-stock-cpan-tariff":"installed-cpan-tariff"
	, candidate
	, verifier: lane.verifier
	,...result
	, hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins}
	, log: sha256(log)};
const compact=canonicalJson(record);if(repair)await repairedTariffPositions(JSON.parse(compact));else if(successor)successorPerlTariffPositions(JSON.parse(compact));await writeFile(out,compact,{flag: "wx"});console.log("Verified original CPAN Tariff evidence: "+sha256(compact));
