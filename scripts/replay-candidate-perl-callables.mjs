/** @file Verify the original four-ABI CPAN upload, both builds and all 32 installed pairs before emitting a receipt. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../src/release/package-set-receipt.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { singleAttemptJob,checkUploadEvent } from "./lib/candidate-actions-upload.mjs";
import { corpusCandidate,checkCorpusTap } from "./lib/candidate-npm-corpus.mjs";
import { installedSuiteLanes,checkInstalledSuiteOrigin,perlFieldOrigin,perlStructuredOrigin } from "./lib/candidate-installed-origin.mjs";
import { perlRecordTitle,perlRecordFields,verifyPerlRecordInstall } from "./lib/candidate-perl-record-fields.mjs";
import { checkPerlCallableTap,checkPerlPrimitiveResult,perlPrimitivePositions } from "./lib/candidate-perl-callables.mjs";
import { perlProofConfigs,perlProofModes } from "./lib/candidate-perl-proof.mjs";
import { perlProofArchive,qualifyPerlTracePair } from "./lib/candidate-perl-proof-install-check.mjs";
import {perlCollectionExports} from "./lib/candidate-perl-collection-exports.mjs";
import {perlOptionField,structuredParent} from "./lib/candidate-perl-option-field.mjs";
import {perlStructuredTitle,perlStructuredPositions,structuredPerlCaller,verifyPerlStructuredInstall} from "./lib/candidate-perl-structured.mjs";
import {structuredCallableArities,structuredCallableExports,structuredCallableReviewedIr} from "../tests/helpers/structured-callable-fixture.mjs";
import {requireCompleteSuiteUploads} from "./lib/candidate-suite-replay.mjs";
import {installedArtifactName} from "./lib/candidate-installed-origin.mjs";
import {successorPerlCorpusLane,perlSuiteEvents,checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {repairedCpanInputs} from "./lib/repaired-cpan-inputs.mjs";
import {runCpanConsumer} from "./lib/repaired-perl-corpus-worker.mjs";
import {compareRepairedCpanDeliveries} from "./lib/repaired-cpan-deliveries.mjs";
import {directIdentityContract,directIdentitySource} from "./lib/candidate-callable-identity.mjs";
import {repairedCpanOwnershipCases} from "./lib/repaired-cpan-ownership.mjs";

// Record mode: --records RUN JOB CHECKOUT OUTPUT [ZIP]. The original callback invocation is unchanged.
const args=process.argv.slice(2),repair=args[0]==="--repair",unified=repair||args[0]==="--successor",picked=unified?args.splice(0,4):null;
const projectExports=!unified&&args[0]==="--collection-exports",projectOption=!unified&&args[0]==="--option-field";
const record=unified?picked[1]==="perl-collections":projectExports || args[0]==="--records",structured=unified?picked[1]==="perl-structured-callables":projectOption || args[0]==="--structured",multi=record||structured;
const lane=unified?successorPerlCorpusLane(picked[1],Number(picked[2]),Number(picked[3]),repair):multi?(structured?perlStructuredOrigin:perlFieldOrigin)(Number(args[1]),Number(args[2])):installedSuiteLanes.perl;
const candidate=lane.artifactProduct??corpusCandidate;
const [checkout,out,zip,...extra]=args.slice(!unified&&multi ? 3 : 0);assert.ok(out && !extra.length);
const cwd=await realpath(checkout),output=resolve(out),suite=lane.only,component=structured?"LeanBridge::Structured":record ? "LeanBridge::Collections" : "LeanBridge::Callables";
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);clean();
const api=p=>JSON.parse(corpusApi(p)),checkedSources=structured?structuredPerlCaller(n=>git("show",candidate+":tests/fixtures/structured-callable-consumers/"+n)):null;
const source=structured?checkedSources.caller.toString():git("show",candidate+":tests/fixtures/"+(record ? "collection" : "callable")+"-consumers/perl.pl").toString();
const test=sha256(git("show",candidate+":tests/"+suite+".test.mjs")),caller=sha256(source),verifier=lane.verifier;
const run=api("runs/"+lane.run);assert.equal(run.conclusion,"success","Wait for the terminal installed CPAN job");
const job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);
const list=api("runs/"+lane.run+"/artifacts?per_page=100");
if(unified)requireCompleteSuiteUploads(lane,list,job);else assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
const matches=list.artifacts.filter(a=>a.name===installedArtifactName(lane,suite));assert.equal(matches.length,1);
const a=api("artifacts/"+matches[0].id);assert.equal(a.id,matches[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);
if(repair)assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id,job.runner_group_name],[run.head_branch,run.repository.id,run.repository.id,"GitHub Actions"]);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);
assert.ok(events.some(s=>s.startsWith("Lean (version 4.32.2,") && s.includes("f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const read=(d,f)=>readFile(join(d,f)),json=async(d,f)=>JSON.parse(await read(d,f)),routes=["ordinary-source","reviewed-ir"];
	const comparison=await read(root,"comparison.json"),originals={},evidence={},tools=new Map();let rows;
	const span=unified?perlSuiteEvents(events,suite,sha256(comparison)):events,resolutions={};
	const projections=[],contracts={};
	assert.deepEqual(events.filter(e=>e.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(comparison)]);
	for(const pass of ["first","second"])
	{
		const dir=join(root,pass),t=await read(dir,"run.tap"),raw=await read(dir,"report.json"),projected=[];
		if(projectExports || projectOption || (unified&&multi)) projections.push({pass,routes: projected});
		if(multi) checkCorpusTap(t.toString(),structured?perlStructuredTitle:perlRecordTitle);else checkPerlCallableTap(t.toString());
		originals[pass]={tap: sha256(t),report: sha256(raw)};const {reports}=JSON.parse(raw);
		assert.deepEqual(reports.map(r=>r.path),multi ? routes.flatMap(p=>perlProofConfigs.map(()=>p)) : routes);const normalized=[];evidence[pass]={};
		for(const route of routes)
		{
			const refs=reports.filter(r=>r.path===route),[r]=refs;
			const path=join(dir,r.path),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(path,"handoff/package-set-receipt.json")});
			assert.deepEqual(r.packages,receipt.packages);assert.deepEqual([r.receiptSha256,result.archives],[result.receiptSha256,2]);
			assert.deepEqual([r.profile,r.sourceRemovedBeforeInstallation,multi ? r.compilerFreeExecution : r.compilerFreePath,r.offlineInstall],["perl",true,true,true]);
			if(structured) assert.deepEqual(r.consumerSourceHashes,checkedSources.sources);else assert.equal(r.consumerSha256,caller);
			const bytes=await read(path,"model.json"),model=JSON.parse(bytes),ir=model.bindingIr,positions=(structured?perlStructuredPositions:record ? perlRecordFields : perlPrimitivePositions)(ir,source);
			if(repair&&!multi)
			{
				const witness={binding: hashBindingIr(ir),caller: directIdentitySource("perl",source),contract: directIdentityContract(ir)};
				if(pass==="first")contracts[route]=witness;else assert.deepEqual(witness,contracts[route]);
			}
			for(const ref of refs) for(const k of ["profile","packages",structured?"consumerSourceHashes":"consumerSha256","bindingIrSha256","receiptSha256","modelSha256","sourceTreeSha256"]) assert.deepEqual(ref[k],r[k],k);
			assert.deepEqual([r.bindingIrSha256,r.modelSha256,r.sourceTreeSha256],[hashBindingIr(ir),sha256(bytes),receipt.source.treeSha256]);
			assert.equal(model.sourceIdentity.sourceTreeSha256,r.sourceTreeSha256);
			if(projectExports || (unified&&record)) projected.push({path: r.path,binding: r.bindingIrSha256,model: r.modelSha256,receipt: r.receiptSha256,signatures: perlCollectionExports(ir,source)});
			if(projectOption || (unified&&structured))
			{
				const site=perlOptionField(ir,...["perl.pl","perl-values.pl"].map(n=>git("show",candidate+":tests/fixtures/structured-callable-consumers/"+n)));
				projected.push({path: r.path,binding: r.bindingIrSha256,model: r.modelSha256,receipt: r.receiptSha256,site});
			}
			const cfg=await json(path,"lean-bridge.exports.json"),review=model.sourceIdentity.reviewedBindingIr;
			assert.deepEqual(cfg.targets.cpan,{module: component,version: "1.000"});
			assert.equal(Boolean(review),r.path==="reviewed-ir");
			if(review)
			{
				assert.equal(review.path,structured?"structured.binding-ir.json":record ? "reviewed.binding-ir.json" : "callables.binding-ir.json");assert.equal(sha256(await read(path,review.path)),review.sourceSha256);
				if(structured) assert.deepEqual(await json(path,review.path),structuredCallableReviewedIr());
			}
			else if(structured)
			{
				assert.deepEqual(cfg.exports,structuredCallableExports());
				assert.deepEqual(cfg.arities,Object.fromEntries(Object.entries(structuredCallableArities).filter(([n])=>cfg.exports.includes(n))));
			}
			else assert.equal(cfg.exports.length,record ? 35 : 58);
			const archives={},packages={},installs=[],traces=[];
			assert.deepEqual(r.packages.map(p=>p.role).sort(),["component","runtime"]);
			for(const p of r.packages)
			{
				assert.deepEqual([p.ecosystem,p.target,p.profile],["cpan","cpan","native-library-v1"]);assert.equal(p.artifacts.length,1);
				const [a]=p.artifacts;archives[a.path]=a.sha256;
				packages[p.role]=await perlProofArchive(path,p,{archives,modelSha256: r.modelSha256,bindingIrFileSha256: sha256(canonicalJson(ir))},component);
			}
			const rt=packages.runtime.manifest,comp=packages.component.manifest;assert.equal(comp.runtimeIdentity,rt.runtimeIdentity);assert.equal(comp.runtimeVersion,rt.version);
			for(const p of r.packages) assert.deepEqual(p.requires,p.role==="runtime" ? [] : [{ecosystem: "cpan",name: rt.distribution,version: rt.version}]);
			for(const configuration of perlProofConfigs) for(const mode of perlProofModes)
			{
				assert.equal(span.filter(x=>x===[pass,r.path,configuration,mode].join(" ")).length,1);
				const d=join(path,"installs",configuration,mode),{row: x,abis}=await qualifyPerlTracePair({dir: d,configuration,mode,caller,packages});
				if(unified)
				{
					const raw=await read(d,"component-only.json"),resolution=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(resolution));
					assert.equal(sha256(raw),x.resolution);checkCpanResolution(resolution,r.packages,component,events);
					assert.ok(events.some(e=>e.startsWith(x.interpreter.executableSha256+"  /")&&e.endsWith("/.toolchains/perl/"+configuration+"/bin/perl")));
					resolutions[[pass,r.path,configuration,mode].join("/")]=x.resolution;
				}
				const interpreter=x.interpreter.executableSha256,operations=[x.traces.runtime.operation,x.traces.component.operation];
				if(tools.has(configuration)) assert.equal(tools.get(configuration),interpreter);else tools.set(configuration,interpreter);
				traces.push(sha256(canonicalJson(x)));
				if(multi)
				{
					if(structured) assert.deepEqual(abis,[x.result.abi,x.result.abi]);
					const semantic=(structured?verifyPerlStructuredInstall:verifyPerlRecordInstall)(refs[perlProofConfigs.indexOf(configuration)],x,await json(d,"installed-files.json"));
					installs.push({configuration,mode,semantic,interpreter,operations});continue;
				}
				checkPerlPrimitiveResult(configuration,x.interpreter,x.result,abis);assert.equal(x.relocated,true);
				const stdout=sha256(JSON.stringify(JSON.parse(canonicalJson(x.result)))+"\n");
				assert.deepEqual([x.stdout,x.relocatedStdout],[stdout,stdout]);assert.deepEqual(x.result.primitives,r.result.primitives);assert.equal(x.result.checks,r.checks);
				if(configuration===perlProofConfigs[0]) assert.deepEqual(x.result,r.result);
				installs.push({configuration,mode,abi: x.result.abiKey,stdout,interpreter,operations});
			}
			evidence[pass][r.path]=traces;
			normalized.push({path: r.path,packages: r.packages,receipt: r.receiptSha256,model: r.modelSha256,binding: r.bindingIrSha256,sourceTree: r.sourceTreeSha256,positions,installs});
		}
		assert.notEqual(normalized[0].receipt,normalized[1].receipt);
		const archive=(r,role)=>r.packages.find(p=>p.role===role).artifacts[0].sha256;
		assert.equal(archive(normalized[0],"runtime"),archive(normalized[1],"runtime"));assert.notEqual(archive(normalized[0],"component"),archive(normalized[1],"component"));
		if(rows) assert.deepEqual(normalized,rows);else rows=normalized;
	}
	assert.equal(new Set(tools.values()).size,4);
	assert.equal(comparison.toString(),canonicalJson({candidate,verifier,test,caller,originals,rows}));clean();
	const hosted={run: run.id,job: job.id,attempt: run.run_attempt,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
	if(multi||repair) hosted.conclusion=job.conclusion;
	const extraFacts={};
	if(repair)
	{
		const identity=repairedCpanInputs(suite,test,caller,rows.map(r=>r.sourceTree));
		assert.equal(events.filter(e=>e===suite+" repaired inputs "+identity).length,1);
		const bins=await realpath(process.env.LEAN_BRIDGE_CPAN_TOOLCHAINS),fresh={};
		for(const row of rows)
		{
			const route=row.path,traces=[];fresh[route]=traces;
			for(const c of perlProofConfigs)for(const m of perlProofModes)
			{
				traces.push(runCpanConsumer(cwd,root,suite,route,c,m,bins,sha256(comparison)));
				console.log(suite+" "+route+" "+c+" "+m+": independently reinstalled");
			}
		}
		extraFacts.inputs=identity;extraFacts.fresh=fresh;if(!multi)extraFacts.ownership=contracts;
	}
	const compact=canonicalJson({schemaVersion: 1,scope: lane.scope??"installed-four-abi-perl-primitive-callables",candidate,verifier,test,caller,originals,rows,evidence,hosted,log: sha256(log),comparison: sha256(comparison),...unified?{suite,resolutions,projections}:{},...extraFacts});
	let result=compact;
	if(repair)
	{
		const previous=await readFile(new URL("../docs/evidence/successor-c601940/"+suite+"-hosted.json",import.meta.url)),r=JSON.parse(compact);
		const facts=compareRepairedCpanDeliveries(suite,previous,r);
		if(!multi)facts.directPositions=repairedCpanOwnershipCases(await readFile(new URL("../docs/evidence/successor-c601940/direct-callable-sites.json",import.meta.url)),r);
		result=canonicalJson({...r,...facts});
	}
	if(projectExports)
	{
		const parent=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-collections.json",import.meta.url));
		assert.equal(compact,parent.toString(),"Export review requires the identical previously accepted four-ABI receipt");
		result=canonicalJson({schemaVersion: 1,scope: "perl-collection-exports",candidate,parent: sha256(parent),caller,hosted,builds: projections});
	}
	if(projectOption)
	{
		const parent=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-structured-callables.json",import.meta.url));
		assert.equal(sha256(parent),structuredParent);
		assert.equal(compact,parent.toString(),"Expected the complete original four-ABI replay");
		result=canonicalJson({schemaVersion: 1,scope: "perl-option-field",candidate,parent: structuredParent,caller,hosted,builds: projections});
	}
	await writeFile(output,result,{flag: "wx"});console.log(suite+" replay: "+sha256(result));
});
