/** @file Authenticate original multi-target releases, then join only the clients that actually completed. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate,successorNpmProduct,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {exchangeRoutes as routes,exchangePackageNames,replayManagedExchangePackages} from "./lib/candidate-managed-exchange-archive.mjs";
import {exchangeHosts,exchangePrograms,exchangePlacements,managedExchangeContract,exchangeCaller} from "./lib/candidate-exchange-placements.mjs";
import {portableExchangeHosts,portableRustSource,portableExchangePositions,replayPortableExchangePackages,portableExchangeCaller} from "./lib/candidate-portable-exchange.mjs";
import {checkFinVendor} from "./lib/candidate-language-fin-archives.mjs";
import {fieldFiles} from "./lib/candidate-managed-fields.mjs";
import {managedExchangeProducer,repairedManagedExchangeProducer,successorManagedFields} from "./lib/successor-managed-exchange.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {portableFieldFiles} from "./lib/candidate-portable-fields.mjs";
import {portableExchangeProducer,repairedPortableExchangeProducer,successorPortableFields} from "./lib/successor-portable-exchange.mjs";
import {checkPortableTicketAuthor} from "./lib/repaired-portable-ticket-inputs.mjs";
import {portableBaseJob,portableBaseObservation,portableBaseRun,portableBaseSteps,successorExchangeObservation} from "./lib/successor-exchange-observations.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",baseOnly=args[0]==="--successor-exchange-only",successor=repair||baseOnly||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,dest,mode,...extra]=successor?args.slice(3):args,portable=mode==="--portable";assert.ok(checkout && dest && !extra.length && (portable || mode===undefined));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),{prepareStagedQuoteProject}=await load("tests/helpers/staged-quote-project.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const groups={dotnet: ["dotnet"],php: ["php-native"],jvm: ["java","kotlin"]},titles={
	jvm: "Java and Kotlin clients retain, repack and return functions from installed Maven packages"
	, php: "ordinary and reviewed Composer consumers forward application functions and exchange Tickets"
	, dotnet: "both NuGet author routes forward application delegates and exchange distinct Tickets"
};
const uri=successor?{verifier: portable?(repair?repairedPortableExchangeProducer:portableExchangeProducer):(repair?repairedManagedExchangeProducer:managedExchangeProducer),run: Number(args[1]),job: Number(args[2])}:portable?{verifier: "8bbfc6432f91689d55340f338f57b0b7dbd4ae76",run: 48163093146,job: 147820575542}:{verifier: "422ac32add263467ba76fd40fdb853c7ad0f8961",run: 48160815516,job: 147812504134};
if(successor)assert.ok([uri.run,uri.job].every(n=>Number.isSafeInteger(n)&&n>0));
if(baseOnly)assert.deepEqual([portable,uri.run,uri.job],[true,portableBaseRun,portableBaseJob]);
const hash=o=>sha256(canonicalJson(o)),parse=b=>{const o=JSON.parse(b);assert.equal(b.toString(),canonicalJson(o));return o;};
const json=async p=>parse(await readFile(p)),pins={},inputs={},programs={};
const portableSources=Object.entries(portableExchangeHosts).flatMap(([h,[,ext]])=>["tariff-application-function.","tariff-incoming-observer.",...h==="rust"?[]:["tariff-ticket-application."]].map(prefix=>"structured-types/"+prefix+ext));
for(const f of [...portable?portableSources:[...Object.values(exchangePrograms),"jvm-tasks/Observe.java","jvm-tariff/Ownership.java","structured-types/tariff-application-observer.php","structured-types/tariff-incoming-observer.cs"],"structured-types/pass-application-quote.lean","structured-types/exchange-ticket.lean"])
{const path="tests/fixtures/"+f,raw=blob(path);inputs[path]=sha256(raw);programs[f]=raw.toString("utf8");}
for(const f of ["staged-quote-project",...portable?["native-incoming-consumers","type-corpus-rust","python-wheel-install"]:["managed-application-packages","jvm-function-fields-installed","php-application-installed","dotnet-application-installed"]])
{const path="tests/helpers/"+f+".mjs";inputs[path]=sha256(blob(path));}
const program=p=>{assert.ok(Object.hasOwn(programs,p));return programs[p];};
const authors={},scratch=await mkdtemp(join(tmpdir(),"managed-exchange-authors-"));
try
{
	for(const route of routes)
	{
		const dir=join(scratch,route);await prepareStagedQuoteProject(dir,route,portable?["cargo","pypi","rubygems"]:Object.keys(exchangePackageNames),{hostFunctions: true,ticketExchange: true});
		const tree=(await inspectLeanProject(dir)).sourceTreeSha256,source=sha256(await readFile(join(dir,"Owned.lean")));
		const config=parse(await readFile(join(dir,"lean-bridge.exports.json")));
		const trees=portable?["4494c4d52675432512f919ec31d928fbfa7bf6bc96c4cd13331551f0f1b39952","51deeaabfb9f2f6ab5b608632455ef7d18fb5963ab306adfb62680a12c69bc87"]:["57b8a53f10b5ebc8c8dd56d2209cfd538aa20f3daf4ec45cac015d541d8fa6eb","4be08cc3242eb81c31172c3f8e4b3b97c040708a9b42d7fe19589b49ca46f269"];
		assert.equal(tree,trees[routes.indexOf(route)]);
		if(repair&&portable)checkPortableTicketAuthor(route,tree,inputs);
		assert.equal(source,"a758f8e7a4210d99fe965aa06c4b42006df3c087c70f2bde8d0e1403c30a98fb");
		const reviewed=route==="reviewed"?await readFile(join(dir,"api.binding-ir.json"),"utf8"):null;authors[route]={route,tree,source,config,reviewed};
	}
}
finally
{await rm(scratch,{recursive: true});}
const contract=managedExchangeContract(parse(Buffer.from(authors.reviewed.reviewed)));for(const route of routes) authors[route].contract=contract;
const portablePrograms={};
if(portable)
{
	const rust=await readFile(new URL("./fixtures/candidate-ticket-exchange.rs",import.meta.url),"utf8");assert.equal(sha256(rust),portableRustSource);
	for(const [h,[,ext]] of Object.entries(portableExchangeHosts))
	{
		const file=prefix=>program("structured-types/tariff-"+prefix+"."+ext);
		const p={application: file("application-function"),observer: file("incoming-observer"),tickets: h==="rust"?rust:file("ticket-application")};
		portableExchangePositions(h,p.application,p.tickets);portablePrograms[h]=p;
	}
}
else for(const h of exchangeHosts) exchangePlacements(h,program(exchangePrograms[h]));
if(dest==="--preflight")
{console.log("Independent ordinary/reviewed authors and "+(portable?"three portable":"four managed")+" public Ticket exchange callers verified");process.exit(0);}
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+uri.run),job=singleAttemptJob(api,run),list=api("runs/"+uri.run+"/artifacts?per_page=100");
if(successor)
{
	const count=portable&&!baseOnly?8:7;
	assert.deepEqual([run.conclusion,job.id,job.runner_group_name,list.total_count,list.artifacts.length],[baseOnly?"failure":"success",uri.job,"GitHub Actions",count,count]);
	if(baseOnly)portableBaseSteps(job);
}
const log=corpusApi("jobs/"+uri.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const once=msg=>assert.equal(events.filter(l=>l===msg).length,1,msg),buildStep=portable?"Build both exact portable author routes twice":"Build both exact author routes twice",execution=portable?"Require all portable exchange clients":"Require all four installed language clients";
const setup=["Check out the verifier","Check out the immutable candidate",portable?"Install the producer and pin both Python, Ruby and Rust consumer toolchains":"Install producer and offline consumer prerequisites",buildStep];
const tag=portable?"portable-exchange":"managed-exchange",languages=portable?"Python, Ruby and Rust":"Java, Kotlin, C# and PHP";
const title=(repair?"Installed repaired Ticket and function fields in ":successor?"Installed successor Ticket and function fields in ":"Installed Ticket exchanges in ")+languages;
if(successor&&!portable)once("Verified third-party Maven feed: 66788d0f1faf47d380bd560d6997304ef791bbfbcee8a7a2fbebd8c38f9c624e (460 files, no project packages)");
const open=async(key,uploadStep,more,maxMiB,inspect)=>{
	const suite=tag+"-"+key;
	const lane={...uri,host: portable?"portable":"managed",tag: repair?"repaired-"+tag:successor?"unified-"+tag:tag,artifactProduct: candidate,only: suite,workflow: "candidate-"+tag+".yml",title,setup: [...setup,...more],execution,uploadStep,maxMiB,independentSuite: baseOnly};
	const found=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+uri.verifier);assert.equal(found.length,1,key);
	const a=api("artifacts/"+found[0].id);assert.equal(a.id,found[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	if(successor)assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
	const end=job.steps.find(s=>s.name===uploadStep).number;assert.ok(lane.setup.every(name=>job.steps.find(s=>s.name===name).number<end));
	pins[key]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest};return withBoundedCandidateArchive(a,null,maxMiB,inspect);
};
const base=await open("author",portable?"Retain rebuilt portable package comparisons and author identities":"Retain independent package comparisons and source identities",[],12,async root=>{
	const c=await json(join(root,"comparison.json"));assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,candidate,uri.verifier,inputs]);assert.deepEqual(Object.keys(c.observed).sort(),routes);
	const expected=["comparison.json"];
	for(const route of routes)
	{
		const [a,b]=c.observed[route];assert.equal(c.observed[route].length,2);assert.deepEqual(a,b);
		const m=await json(join(root,route,"model.json")),author=authors[route];
		assert.equal(hash(m),a.model);assert.equal(m.sourceIdentity.sourceTreeSha256,author.tree);assert.deepEqual([a.tree,a.src],[author.tree,author.source]);
		assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,author.reviewed);assert.deepEqual(managedExchangeContract(m.bindingIr),contract);
		assert.deepEqual(await json(join(root,route,"lean-bridge.exports.json")),author.config);expected.push(route+"/model.json",route+"/lean-bridge.exports.json");
		if(route==="reviewed")
		{assert.equal(await readFile(join(root,"reviewed/api.binding-ir.json"),"utf8"),author.reviewed);expected.push("reviewed/api.binding-ir.json");}
		for(const pass of ["first","second"]) once(route+"/"+pass+": original release "+a.receiptSha256);
	}
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());once("Verified rebuilt exchange packages "+hash(c));return c;
});
const comparisons={author: hash(base)},packed={},locks={},vendor={};
for(const route of routes)
{
	const tools={nativeArtifactPaths,readVerifiedPackageSetReceipt},facts=base.observed[route][0];
	if(portable)
	{
		const original=await open(route,"Retain original "+route+" wheel gem and crate",[],240,root=>replayPortableExchangePackages(root,facts,authors[route],tools));
		packed[route]=original.packed;locks[route]=original.lock;
	}
	else packed[route]=await open(route,"Retain original "+route+" Maven NuGet and Composer archives",[],240,root=>replayManagedExchangePackages(root,facts,authors[route],tools));
}
if(portable) await open("vendor","Retain the two verified offline Cargo dependency sets",[],96,async root=>{
	const inventory=[];
	for(const route of routes)
	{
		const dir=join(root,route),d=await json(join(dir,"dependencies.json")),v=await checkFinVendor(dir,locks[route],d);
		assert.deepEqual(base.observed[route][0].vendor,{lock: v.lock,archive: v.archive,metadata: hash(d)});vendor[route]=v;inventory.push(route+"/dependencies.json",route+"/"+d.archive);
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
});
assert.equal(packed.ordinary.runtime,packed.reviewed.runtime);for(const k of ["tree","binding","receipt","model"]) assert.notEqual(packed.ordinary[k],packed.reviewed[k]);
const callers={},unavailable=[];
for(const [group,hosts] of Object.entries(portable?portableExchangeHosts:groups))
{
	const step=portable?"Install and exercise the "+group+" exchange callers":"Run original installed "+group+" exchange clients",upload="Retain "+group+" exchange observations"+(portable?"":" and terminal TAP");
	const actual=job.steps.filter(s=>s.name===upload);assert.equal(actual.length,1);
	if(actual[0].conclusion!=="success")
	{
		assert.equal(job.conclusion,"failure");assert.equal(actual[0].conclusion,"skipped");assert.ok(!list.artifacts.some(a=>a.name==="candidate-"+tag+"-"+group+"-"+candidate+"-"+uri.verifier));unavailable.push(group);continue;
	}
	if(portable)
	{
		callers[group]=await open(group,upload,[step],4,async root=>{
			assert.deepEqual(await nativeArtifactPaths(root),["report.json"]);const r=await json(join(root,"report.json"));
			assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.profile,r.comparison,Object.keys(r.clients).sort()],[1,candidate,uri.verifier,group,hash(base),routes]);
			const facts={};for(const route of routes)
			{
				const row=r.clients[route];facts[route]={[group]: portableExchangeCaller(group,row,packed[route],portablePrograms[group],vendor[route])};
				once(route+"/"+group+" installed exchange "+hash(row));for(let i=0;i<row.all.length;i++) once(route+"/"+group+"/"+i+": original offline caller");
			}
			once(group+" exchange report "+hash(r));comparisons[group]=hash(r);return {facts,report: hash(r)};
		});continue;
	}
	callers[group]=await open(group,upload,[step],8,async root=>{
		const c=await json(join(root,"comparison.json")),tap=await readFile(join(root,"run.tap"));checkCorpusTap(tap.toString(),titles[group]);
		assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.stage,c.inputs,c.comparison,c.tap],[1,candidate,uri.verifier,group,inputs,hash(base),sha256(tap)]);
		const facts={};assert.deepEqual(Object.keys(c.reports).sort(),routes);
		for(const route of routes)
		{
			const row=await json(join(root,route+".json"));assert.equal(c.reports[route],hash(row));
			facts[route]=Object.fromEntries(hosts.map(h=>[h,exchangeCaller(h,row,packed[route],program)]));
		}
		assert.deepEqual(await nativeArtifactPaths(root),["comparison.json","ordinary.json","reviewed.json","run.tap"]);comparisons[group]=hash(c);
		once(group+" verified installed exchange "+hash(c));return {facts,tap: c.tap,reports: c.reports};
	});
}
assert.ok(Object.keys(callers).length>0,"No complete installed exchange client");
if(baseOnly)assert.deepEqual(unavailable,[]);else if(!unavailable.length) assert.equal(job.conclusion,"success");assert.equal(new Set(Object.values(pins).map(a=>a.upload)).size,Object.keys(pins).length);
let fields;
if(successor&&!baseOnly)
{
	const family=portable?"portable":"managed",files=portable?portableFieldFiles:fieldFiles;
	const source=Object.fromEntries(Object.entries(files).map(([h,file])=>[h,execFileSync("git",["show",uri.verifier+":scripts/fixtures/candidate-"+family+"-fields/"+file],{cwd: new URL("../",import.meta.url),encoding: "utf8"})]));
	const ticketSources=portable?portablePrograms:Object.fromEntries(exchangeHosts.map(h=>[h,program(exchangePrograms[h])]));
	const steps=portable?["Verify the fresh portable handoffs for the field callers","Install and relocate the three downstream field callers"]:["Verify the fresh handoffs for the field callers","Install and relocate the four downstream field callers"];
	fields=await open("fields",portable?"Retain successor portable field reports":"Retain successor installed field reports",steps,4,async root=>{
		const declared={scope: "same-job-"+tag,candidate,verifier: uri.verifier,comparison: hash(base),packed,...portable?{vendor}:{}},reports={};
		const selected=await json(join(root,"field-input.json"));assert.deepEqual(selected,declared);once("Same-job field packages "+hash(declared));
		const entries=["field-input.json"];
		for(const group of Object.keys(portable?portableExchangeHosts:groups))
		{
			const file="fields/"+group+"/report.json";entries.push(file);const r=await json(join(root,file));reports[group]=r;
			for(const [route,row] of Object.entries(r.rows))
			{once(route+"/"+group+" original receipt "+packed[route].receipt);once(route+"/"+group+" relocated fields "+hash(row));}
			once(group+" fields report "+hash(r));
		}
		assert.deepEqual(await nativeArtifactPaths(root),entries.sort());
		const classify=portable?successorPortableFields:successorManagedFields;
		return {parent: hash(declared),reports,...classify(declared,callers,reports,source,ticketSources,repair)};
	});
	assert.equal(new Set(Object.values(pins).map(a=>a.upload)).size,list.total_count);
}
clean();const receipt={schemaVersion: 1,candidate,scope: baseOnly?"successor-portable-exchange-without-fields":(repair?"repaired-installed-":successor?"successor-installed-":"installed-")+tag,...uri,attempt: 1,conclusion: job.conclusion,log: sha256(log),inputs,pins,comparisons,packed,...portable?{vendor}:{},...fields?{fields}:{},callers,unavailable};
if(baseOnly)portableBaseObservation(receipt);else if(successor)successorExchangeObservation(portable?"portable":"managed",receipt,repair);
const raw=canonicalJson(receipt);
await writeFile(resolve(dest),raw,{flag: "wx"});console.log("Verified original exchange consumers "+Object.keys(callers).join(",")+" "+sha256(raw));
