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
import { corpusCandidate as candidate } from "./lib/candidate-npm-corpus.mjs";
import { installedSuiteLanes,checkInstalledSuiteOrigin } from "./lib/candidate-installed-origin.mjs";
import { checkPerlCallableTap,checkPerlPrimitiveResult,perlPrimitivePositions } from "./lib/candidate-perl-callables.mjs";
import { perlProofConfigs,perlProofModes } from "./lib/candidate-perl-proof.mjs";
import { perlProofArchive,qualifyPerlTracePair } from "./lib/candidate-perl-proof-install-check.mjs";

const [checkout,out,zip,...extra]=process.argv.slice(2);assert.ok(out && !extra.length);
const cwd=await realpath(checkout),output=resolve(out),lane=installedSuiteLanes.perl,suite=lane.only;
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);clean();
const api=p=>JSON.parse(corpusApi(p)),source=git("show",candidate+":tests/fixtures/callable-consumers/perl.pl").toString();
const test=sha256(git("show",candidate+":tests/perl-callables.test.mjs")),caller=sha256(source),verifier=lane.verifier;
const run=api("runs/"+lane.run),job=api("jobs/"+lane.job);assert.equal(run.conclusion,"success","Wait for the terminal installed CPAN job");
const list=api("runs/"+lane.run+"/artifacts?per_page=100");assert.equal(list.total_count,1);assert.equal(list.artifacts.length,1);
const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
assert.ok(events.some(s=>s.startsWith("Lean (version 4.32.2,") && s.includes("f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const read=(d,f)=>readFile(join(d,f)),json=async(d,f)=>JSON.parse(await read(d,f)),routes=["ordinary-source","reviewed-ir"];
	const comparison=await read(root,"comparison.json"),originals={},evidence={},tools=new Map();let rows;
	assert.deepEqual(events.filter(e=>e.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(comparison)]);
	for(const pass of ["first","second"])
	{
		const dir=join(root,pass),t=await read(dir,"run.tap"),raw=await read(dir,"report.json");checkPerlCallableTap(t.toString());
		originals[pass]={tap: sha256(t),report: sha256(raw)};const {reports}=JSON.parse(raw);
		assert.deepEqual(reports.map(r=>r.path),routes);const normalized=[];evidence[pass]={};
		for(const r of reports)
		{
			const path=join(dir,r.path),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(path,"handoff/package-set-receipt.json")});
			assert.deepEqual(r.packages,receipt.packages);assert.deepEqual([r.receiptSha256,result.archives],[result.receiptSha256,2]);
			assert.deepEqual([r.profile,r.sourceRemovedBeforeInstallation,r.compilerFreePath,r.offlineInstall,r.consumerSha256],["perl",true,true,true,caller]);
			const bytes=await read(path,"model.json"),model=JSON.parse(bytes),ir=model.bindingIr,positions=perlPrimitivePositions(ir,source);
			assert.deepEqual([r.bindingIrSha256,r.modelSha256,r.sourceTreeSha256],[hashBindingIr(ir),sha256(bytes),receipt.source.treeSha256]);
			assert.equal(model.sourceIdentity.sourceTreeSha256,r.sourceTreeSha256);
			const cfg=await json(path,"lean-bridge.exports.json"),review=model.sourceIdentity.reviewedBindingIr;
			assert.deepEqual(cfg.targets.cpan,{module: "LeanBridge::Callables",version: "1.000"});
			assert.equal(Boolean(review),r.path==="reviewed-ir");
			if(review)
			{
				assert.equal(review.path,"callables.binding-ir.json");assert.equal(sha256(await read(path,review.path)),review.sourceSha256);
			}
			else assert.equal(cfg.exports.length,58);
			const archives={},packages={},installs=[],traces=[];
			assert.deepEqual(r.packages.map(p=>p.role),["component","runtime"]);
			for(const p of r.packages)
			{
				assert.deepEqual([p.ecosystem,p.target,p.profile],["cpan","cpan","native-library-v1"]);assert.equal(p.artifacts.length,1);
				const [a]=p.artifacts;archives[a.path]=a.sha256;
				packages[p.role]=await perlProofArchive(path,p,{archives,modelSha256: r.modelSha256,bindingIrFileSha256: sha256(canonicalJson(ir))},"LeanBridge::Callables");
			}
			const rt=packages.runtime.manifest,comp=packages.component.manifest;assert.equal(comp.runtimeIdentity,rt.runtimeIdentity);assert.equal(comp.runtimeVersion,rt.version);
			for(const p of r.packages) assert.deepEqual(p.requires,p.role==="runtime" ? [] : [{ecosystem: "cpan",name: rt.distribution,version: rt.version}]);
			for(const configuration of perlProofConfigs) for(const mode of perlProofModes)
			{
				assert.equal(events.filter(x=>x===[pass,r.path,configuration,mode].join(" ")).length,1);
				const d=join(path,"installs",configuration,mode),{row: x,abis}=await qualifyPerlTracePair({dir: d,configuration,mode,caller,packages});
				checkPerlPrimitiveResult(configuration,x.interpreter,x.result,abis);assert.equal(x.relocated,true);
				const stdout=sha256(JSON.stringify(JSON.parse(canonicalJson(x.result)))+"\n");
				assert.deepEqual([x.stdout,x.relocatedStdout],[stdout,stdout]);assert.deepEqual(x.result.primitives,r.result.primitives);assert.equal(x.result.checks,r.checks);
				if(configuration===perlProofConfigs[0]) assert.deepEqual(x.result,r.result);
				const interpreter=x.interpreter.executableSha256;
				if(tools.has(configuration)) assert.equal(tools.get(configuration),interpreter);else tools.set(configuration,interpreter);
				installs.push({configuration,mode,abi: x.result.abiKey,stdout,interpreter,operations: [x.traces.runtime.operation,x.traces.component.operation]});
				traces.push(sha256(canonicalJson(x)));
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
	const compact=canonicalJson({schemaVersion: 1,scope: "installed-four-abi-perl-primitive-callables",candidate,verifier,test,caller,originals,rows,evidence,hosted,log: sha256(log),comparison: sha256(comparison)});
	await writeFile(output,compact,{flag: "wx"});console.log(suite+" replay: "+sha256(compact));
});
