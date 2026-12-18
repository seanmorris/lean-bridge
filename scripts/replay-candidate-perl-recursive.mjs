/** @file Reconstruct both CPAN authors and authenticate every original four-ABI installation and XS/native trace in two clean trials. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,link,mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {constants} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRepairedPerlRecursiveInputs,perlRecursiveHistoryPin} from "./lib/repaired-perl-recursive-inputs.mjs";
import {checkRecursivePerlCaptures} from "./lib/repaired-perl-recursive-builds.mjs";
import {recursivePortableReview} from "./lib/candidate-portable-recursive.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {checkPerlRecursiveBuild,perlRecursiveSites} from "./lib/candidate-perl-recursive-build.mjs";

const [checkout,dest,...args]=process.argv.slice(2);assert.ok(checkout&&dest);
const repairPreflight=dest==="--preflight-repair",repairRun=args[0]==="--repair",candidate=repairPreflight||repairRun?workshopPackageProduct:corpusCandidate;
if(repairRun)args.shift();
const runId=repairRun?Number(args.shift()):null,jobId=repairRun?Number(args.shift()):null;
if(repairRun)assert.ok([runId,jobId].every(n=>Number.isSafeInteger(n)&&n>0));
const stage=args[0]==="--handoffs"?(args.shift(),resolve(args.shift())):null,[saved,...extra]=args;assert.equal(extra.length,0);
if(dest.startsWith("--"))assert.ok(!repairRun&&!stage&&!saved);
const cwd=await realpath(checkout),out=resolve(dest),zip=saved&&await realpath(saved),git=(...v)=>execFileSync("git",v,{cwd}),blob=k=>git("show",candidate+":"+k);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {perlRecursiveCallableDocumentation}=await load("tests/helpers/perl-recursive-callable-docs.mjs"),{perlRecursiveAcyclicConsumer}=await load("tests/helpers/perl-recursive-callable-consumers.mjs");
const suite="perl-recursive-callables",testPath="tests/"+suite+".test.mjs",fx="tests/fixtures/structured-callable-consumers/",base="tests/fixtures/onboarding/structured-callables/",routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
const hash=v=>sha256(canonicalJson(v)),parse=b=>{const v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const lane={
	run: 48248784361
	, job: 148113739043
	, verifier: "1103f3ed9baf6645114b305a0e9904221803c9eb"
	, only: "perl-recursive"
	, tag: "perl-recursive"
	, workflow: "candidate-perl-recursive.yml"
	, title: "Exercise recursive CPAN archives on four Perl ABIs and both install modes"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check immutable inputs and install pinned Lean","Verify or build four version and threading combinations"]
	, execution: "Run both clean builds with prebuilt and XS-only consumers"
	, uploadStep: "Retain CPAN archives and the original sixteen relocated install records per trial"
	, requireSuccess: true
	, maxMiB: 230};
if(repairRun)Object.assign(lane,{run: runId,job: jobId,tag: "repaired-perl-recursive",artifactProduct: candidate,verifier: "f9902d73c758048ca7466a88c93f0e21bc9aed3a"});
const inputs={},trees={},configs={},scratch=await mkdtemp(join(tmpdir(),"lb-perl-recursive-inputs-")),prev=process.cwd();
try
{
	for(const p of ["docs/publish/cpan.md","docs/consume/perl.md"])
	{const b=blob(p),path=join(scratch,p);await mkdir(dirname(path),{recursive: true});await writeFile(path,b,{flag: "wx"});inputs[p]=sha256(b);}
	for(const p of [
		testPath
		, ...["perl-recursive-callable-acceptance","perl-recursive-callable-consumers","perl-recursive-callable-docs","perl-recursive-callable-faults","perl-recursive-callable-probes","perl-recursive-callable-ownership","native-recursive-callable-fixture"].map(n=>"tests/helpers/"+n+".mjs")

		, ...["perl-recursive","perl-recursive-faults","perl-recursive-lifetimes","perl-recursive-ownership","perl-recursive-poison","perl-values","perl"].map(n=>fx+n+".pl")
		, fx+"wit-aliases.lean"
		, base+"Structured.lean"
		, "tests/fixtures/list-consumers/perl-probe-build.pl"
		, "scripts/build-perl-toolchains.mjs"]){
		const b=blob(p);assert.deepEqual(await readFile(join(cwd,p)),b);inputs[p]=sha256(b);
		}
	await symlink(join(cwd,"tests"),join(scratch,"tests"),"dir");process.chdir(scratch);
	const docs=await perlRecursiveCallableDocumentation(),ir=nativeRecursiveCallableReviewedIr(),sites=perlRecursiveSites(ir,blob(fx+"perl-recursive.pl").toString());assert.equal(hash(ir),recursivePortableReview);
	const programs={recursive: sites.source,acyclic: sha256(await perlRecursiveAcyclicConsumer()),lifetimes: inputs[fx+"perl-recursive-lifetimes.pl"],documentation: sha256(docs.consumer)};
	const probes={...Object.fromEntries(["faults","ownership","poison"].map(n=>[n,inputs[fx+"perl-recursive-"+n+".pl"]])),values: sha256(blob(fx+"perl-values.pl").toString().replaceAll("LeanBridge::Structured","LeanBridge::Recursive")+"\n1;\n")};
	for(const route of routes)
	{
		const dir=join(scratch,route),review=route==="reviewed-ir";await mkdir(dir);
		const cfg={schemaVersion: 1,modules: ["Structured"],targets: {cpan: {module: "LeanBridge::Recursive",version: "1.000"}},...review?{}:{exports,arities}};
		for(const f of ["lean-toolchain","lakefile.toml","package.json"])await writeFile(join(dir,f),blob(base+f),{flag: "wx"});
		for(const [f,b] of Object.entries({"Structured.lean": docs.source,"lean-bridge.exports.json": canonicalJson(cfg),...review?{"structured.binding-ir.json": canonicalJson(ir)}:{}}))await writeFile(join(dir,f),b,{flag: "wx"});
		trees[route]=(await inspectLeanProject(dir)).sourceTreeSha256;configs[route]=cfg;
	}
	assert.notEqual(...Object.values(trees));
	if(repairPreflight||repairRun)
	{
		const history=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-recursive.json",import.meta.url)));
		checkRepairedPerlRecursiveInputs(history,{trees,inputs,programs,probes,sites},docs);
		console.log("Verified both repaired CPAN authors, extracted documentation, original public programs and fault probes");
	}
	if(dest==="--preflight")console.log(JSON.stringify({trees,inputs: hash(inputs),programs,probes,sites}));
	else if(!repairPreflight)
	{
		const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);
		const page=api("runs/"+lane.run+"/artifacts?per_page=100");assert.deepEqual([page.total_count,page.artifacts.length],[1,1]);
		const a=api("artifacts/"+page.artifacts[0].id);checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
		assert.equal(job.runner_group_name,"GitHub Actions");assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
		const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));checkUploadEvent(events,a);
		await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
			const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=parse(raw);assert.deepEqual(c,{candidate,verifier: lane.verifier,suite,test: inputs[testPath],rows: c.rows,...repairRun?{captures: c.captures}:{}});
			if(repairRun)
{
				checkRecursivePerlCaptures(c.captures,c.rows);
				const accepted=events.filter(e=>e.startsWith(suite+" first started")||e.startsWith(suite+" second started")||e.startsWith("Recursive CPAN ")||e.startsWith(suite+" checked: "));
				assert.deepEqual(accepted,[...c.captures.flatMap(t=>[suite+" "+t.pass+" started","Recursive CPAN "+t.pass+" author calls "+hash(t.builds)]),suite+" checked: "+sha256(raw)]);
}
			assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+sha256(raw)]);
			const expected=["comparison.json"],originals={};assert.deepEqual(c.rows.map(i=>i.path),routes);
			for(const pass of passes)
{
				const pre=pass+"/",tap=await read(pre+"run.tap"),report=await read(pre+"report.json"),installRecords={};
				assert.deepEqual(await checkPerlRecursiveBuild(join(root,pass),suite,pass==="second"?join(root,"first"):null),c.rows);
				expected.push(pre+"run.tap",pre+"report.json");const {reports}=parse(report);
				for(const row of c.rows)
{
					const path=row.path,prefix=pre+path+"/",review=path==="reviewed-ir",model=parse(await read(prefix+"model.json"));
					assert.equal(row.tree,trees[path]);assert.deepEqual(row.sites,sites);assert.deepEqual(parse(await read(prefix+"lean-bridge.exports.json")),configs[path]);
					assert.deepEqual(model.sourceIdentity.modules.filter(x=>x.module==="Structured").map(x=>x.source.sha256),[sha256(docs.source)]);
					if(review)assert.equal((await read(prefix+"structured.binding-ir.json")).toString(),canonicalJson(ir));
					assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,review?canonicalJson(ir):null);
					expected.push(...["model.json","lean-bridge.exports.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...review?["structured.binding-ir.json"]:[],...pass==="first"?Object.values(row.packages).map(p=>"handoff/"+p.archive.path):[]].map(n=>prefix+n));
					for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
{
						const key=path+"/"+configuration+"/"+mode,p=pre+"installs/"+key+".json",record=await read(p),w=parse(record);
						const rs=reports.filter(r=>r.path===path&&r.perl.slice(1)+"-"+(r.threaded?"threaded":"unthreaded")===configuration&&r.mode===mode);assert.equal(rs.length,1);const [r]=rs;
						assert.deepEqual(r.probes.sources,probes);
						assert.deepEqual([r.sourceSha256,r.acyclicSourceSha256,r.lifetimeSourceSha256,r.documentation.consumerSha256],Object.values(programs));
						expected.push(p);installRecords[key]={
							record: sha256(record)
							, files: hash(r.installedFiles)
							, interpreter: r.perlSha256
							, xs: Object.fromEntries(Object.entries(w.roles).map(([role,i])=>[role,i.installation.outputSha256]))};
}
}
				originals[pass]={tap: sha256(tap),report: sha256(report),installRecords};
}
			assert.deepEqual(await nativeArtifactPaths(root),expected.sort());clean();
			const compact=canonicalJson({...c,schemaVersion: 1,scope: repairRun?"repaired-four-abi-installed-recursive-cpan":"four-abi-installed-recursive-cpan",inputs,trees,programs,probes,originals,comparison: sha256(raw),log: sha256(log),hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
			if(!repairRun)assert.equal(sha256(compact),perlRecursiveHistoryPin);
			if(stage)
{
				await mkdir(stage);const rows={},shared=new Map(),caller=blob(fx+"perl-recursive.pl");assert.equal(sha256(caller),programs.recursive);
				for(const r of c.rows)
{
					const h=join(root,"first",r.path,"handoff"),dest=join(stage,r.path),packages=parse(await readFile(join(h,"package-set-receipt.json"))).packages;
					await mkdir(join(dest,"archives"),{recursive: true});await writeFile(join(dest,"consumer.pl"),caller,{flag: "wx"});
					for(const p of packages)
{
						const [archive]=p.artifacts;assert.deepEqual(archive,r.packages[p.role].archive);
						const to=join(dest,archive.path),prev=shared.get(archive.sha256);
						if(prev)await link(prev,to);else
{await copyFile(join(h,archive.path),to,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);shared.set(archive.sha256,to);}
}
					const observations=Object.fromEntries(r.installs.map(i=>[i.configuration+"/"+i.mode,{checks: i.outcome.checks,perl: "v"+i.configuration.split("-")[0],threaded: i.configuration.endsWith("-threaded"),identities: 0}]));
					const row=canonicalJson({
						product: candidate
						, route: r.path
						, pin: sha256(compact)
						, receipt: r.receipt
						, packages
						, caller: programs.recursive
						, abis: Object.fromEntries(r.installs.map(i=>[i.configuration,i.abi]))
						, observations});
					rows[r.path]=sha256(row);await writeFile(join(dest,"source.json"),row,{flag: "wx"});
}
				await writeFile(join(stage,"stage.json"),canonicalJson({product: candidate,pin: sha256(compact),rows}),{flag: "wx"});
}
			await writeFile(out,compact,{flag: "wx"});console.log("Verified original recursive CPAN upload: "+sha256(compact));
		});
	}
}finally
{process.chdir(prev);await rm(scratch,{recursive: true});}
