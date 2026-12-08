/** @file Build the immutable CPAN callable pair twice; run each pair across four Perls and both delivery modes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,open,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../src/release/package-set-receipt.mjs";
import { stageObservedPackageTest } from "./lib/candidate-handoff-observer.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { perlProofConfigs,perlProofModes } from "./lib/candidate-perl-proof.mjs";
import { checkPerlCallableTap,perlPrimitivePositions,runPerlCallableInstall } from "./lib/candidate-perl-callables.mjs";

const [checkout,dest,toolchains,...rest]=process.argv.slice(2);assert.ok(toolchains && !rest.length);
const cwd=await realpath(checkout),output=resolve(dest),bins=await realpath(toolchains);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);clean();await mkdir(output);
const load=p=>import(pathToFileURL(join(cwd,p)).href),original=p=>git("show",corpusCandidate+":"+p);
const name="perl-callables.test.mjs",source=original("tests/"+name),client="tests/fixtures/callable-consumers/perl.pl",caller=original(client);
assert.deepEqual(await readFile(join(cwd,client)),caller);
const {probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs");
const commands=perlProofConfigs.map(c=>join(bins,c,"bin/perl")),interpreters=[];
for(const [i,c] of perlProofConfigs.entries()) interpreters.push(await probeCheckedRecordPerl(c,commands[i],output));
assert.equal(new Set(interpreters.map(t=>t.executableSha256)).size,4);
const save=(p,d)=>writeFile(p,canonicalJson(d),{flag: "wx"});
let baseline;const originals={};
for(const pass of ["first","second"])
{
	const folder=join(output,pass),scratch=await mkdtemp(join(tmpdir(),"lb-perl-callable-producer-"));
	try
	{
		await mkdir(folder);const staged=await stageObservedPackageTest(cwd,name,scratch,folder);
		assert.deepEqual(await readFile(staged),source);const report=join(folder,"report.json"),tap=join(folder,"run.tap");
		const fd=await open(tap,"wx");console.log(pass+" CPAN builds started");
		try
		{
			const env={...process.env
				, TMPDIR: scratch
				, LEAN_BRIDGE_PERL_CALLABLE_TEST: "1"
				, LEAN_BRIDGE_CALLABLE_REPORT: report
				, LEAN_BRIDGE_PERLS: JSON.stringify(commands)
				, LEAN_BRIDGE_CORPUS_PERL: commands[0]};
			execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",staged],{cwd,stdio: ["ignore",fd.fd,fd.fd],env});
		}
		catch(e)
		{ console.error((await readFile(tap,"utf8")).slice(-7000));throw e; }
		finally
		{ await fd.close(); }
		const t=await readFile(tap,"utf8");checkPerlCallableTap(t);const raw=await readFile(report),{reports}=JSON.parse(raw);
		originals[pass]={tap: sha256(t),report: sha256(raw)};
		assert.deepEqual(reports.map(r=>r.path),["ordinary-source","reviewed-ir"]);const rows=[];
		for(const r of reports)
		{
			const dir=join(folder,r.path),handoff=join(dir,"handoff");
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),positions=perlPrimitivePositions(model.bindingIr,caller.toString());
			assert.deepEqual(r.packages,receipt.packages);assert.equal(result.archives,2);
			assert.equal(r.profile,"perl");for(const k of ["sourceRemovedBeforeInstallation","compilerFreePath","offlineInstall"]) assert.equal(r[k],true);
			assert.equal(r.consumerSha256,sha256(caller));assert.equal(r.receiptSha256,result.receiptSha256);
			assert.equal(r.bindingIrSha256,hashBindingIr(model.bindingIr));assert.equal(r.modelSha256,sha256(bytes));
			assert.equal(r.sourceTreeSha256,model.sourceIdentity.sourceTreeSha256);assert.equal(r.sourceTreeSha256,receipt.source.treeSha256);
			assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),r.path==="reviewed-ir");
			const installs=[];
			for(const [i,configuration] of perlProofConfigs.entries()) for(const mode of perlProofModes)
			{
				console.log(pass,r.path,configuration,mode);
				const x=await runPerlCallableInstall({load,configuration,mode,command: commands[i],handoff,packages: r.packages,caller,output: join(dir,"installs",configuration,mode)});
				assert.deepEqual(x.interpreter,interpreters[i]);assert.deepEqual(x.result.primitives,r.result.primitives);assert.equal(x.result.checks,r.checks);
				if(i===0) assert.deepEqual(x.result,r.result);
				installs.push({configuration
					, mode
					, abi: x.result.abiKey
					, stdout: x.stdout
					, interpreter: x.interpreter.executableSha256
					, operations: [x.traces.runtime.operation,x.traces.component.operation]});
			}
			rows.push({path: r.path,packages: r.packages,receipt: r.receiptSha256,model: r.modelSha256,binding: r.bindingIrSha256,sourceTree: r.sourceTreeSha256,positions,installs});
		}
		assert.notEqual(rows[0].receipt,rows[1].receipt);
		const archive=(row,role)=>row.packages.find(p=>p.role===role).artifacts[0].sha256;
		assert.equal(archive(rows[0],"runtime"),archive(rows[1],"runtime"));assert.notEqual(archive(rows[0],"component"),archive(rows[1],"component"));
		if(pass==="first") baseline=rows;else assert.deepEqual(rows,baseline,"Independent CPAN archives or public executions differ");
		clean();
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
}
const comparison={candidate: corpusCandidate,verifier: process.env.GITHUB_SHA,test: sha256(source),caller: sha256(caller),originals,rows: baseline};
await save(join(output,"comparison.json"),comparison);console.log("perl-callables checked: "+sha256(canonicalJson(comparison)));
