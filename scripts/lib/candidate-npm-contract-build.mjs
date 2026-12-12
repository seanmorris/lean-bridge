/** @file Reconcile npm contract builds with the pinned Lean authors, public JS callers and all browser deployments. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { checkHostNullJavaScriptHostedReport } from "../../tests/helpers/host-null-javascript-hosted-report.mjs";
import { checkCorpusTap,corpusCandidate,successorNpmProduct } from "./candidate-npm-corpus.mjs";
import { runDependentConsumers } from "./candidate-dependent-install.mjs";
import { npmContractArchive,npmContractProfiles,npmContractSuites,nullTitle,optionalTitle } from "./candidate-npm-contracts.mjs";
import { runStrictNpmCaller } from "./candidate-ts-records.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Inspect only one named original. For optional parameters the candidate
 * fixture itself created and compared both clean builds; don't build it twice again.
 *
 * @param folder - Fresh run or authenticated extracted original.
 * @param suite - Selected nullable-value or optional-argument fixture.
 * @param cwd - Clean checkout at the exact candidate revision.
 * @param product - Explicit frozen control or successor under qualification.
 * @param replay - When reading an authenticated successor archive, verify the retained hosted callers separately.
 */
export async function inspectNpmContract(folder,suite,cwd,product=corpusCandidate,replay=null)
{
	assert.ok([corpusCandidate,successorNpmProduct,workshopPackageProduct].includes(product));
	const cfg=npmContractSuites[suite],git=f=>execFileSync("git",["show",product+":"+f],{cwd}),caller=git("tests/fixtures/"+cfg.caller).toString();
	const summary={test: sha256(git("tests/"+cfg.test)),caller: sha256(caller),originals: {},routes: []};
	const routes=["ordinary-source","reviewed-ir"],observations={};
	if(suite==="host-null")
	{
		const lean=sha256(git("tests/fixtures/onboarding/host-null/HostNullDemo.lean"));let baseline;
		for(const pass of ["first","second"])
		{
			const base=join(folder,pass),tap=await readFile(join(base,"run.tap"),"utf8"),raw=await readFile(join(base,"npm/report.json"));checkCorpusTap(tap,nullTitle);
			const report=JSON.parse(raw),verified=checkHostNullJavaScriptHostedReport(report);
			assert.deepEqual([verified.sourceSha256,verified.consumerSha256],[lean,summary.caller]);summary.originals[pass]={tap: sha256(tap),report: sha256(raw)};
			const facts=[];
			for(const r of report.runs)
			{
				const handoff=join(base,"npm",r.path),f=await npmContractArchive(handoff,suite,caller,r.path);
				assert.equal(f.receipt,sha256(canonicalJson(r.receipt)));facts.push({path: r.path,...f,browsers: verified.browserVersions,result: r.result});
				observations[r.path]=handoff;
			}
			if(baseline) assert.deepEqual(facts,baseline);else baseline=facts;
		}
		summary.routes=baseline;
	}
	else
	{
		assert.equal(suite,"optional-parameter");const checker="scripts/check-optional-parameter-npm-ci.mjs";summary.checker=sha256(git(checker));
		assert.equal(sha256(await readFile(join(cwd,checker))),summary.checker);
		for(const [i,r] of ["ordinary","reviewed"].entries())
		{
			const base=join(folder,r),d=join(base,"records"),tap=join(base,"run.tap");
			const tapBytes=await readFile(tap,"utf8");checkCorpusTap(tapBytes,optionalTitle(r));
			const verified=execFileSync(process.execPath,[checker,"--route",r,"--producer",product,"--directory",d,"--tap",tap],{cwd});
			assert.deepEqual(verified,await readFile(join(base,"verified.json")));
			const raw=await readFile(join(d,"report.json")),report=JSON.parse(raw),handoff=join(d,"handoff"),path=routes[i];
			assert.equal(sha256(await readFile(join(d,"check.mjs"))),summary.caller);
			assert.deepEqual(await readFile(join(d,"index.mts")),git("tests/fixtures/optional-parameter-consumers/index.mts"));
			const f=await npmContractArchive(handoff,suite,caller,path);
			assert.equal(report.declarationsSha256,f.declarations);assert.deepEqual(report.profiles,npmContractProfiles);
			assert.deepEqual(report.builds[0],report.builds[1]);
			assert.deepEqual([f.component,f.runtime,f.receipt,f.ir],[report.builds[0].componentArchiveSha256,report.builds[0].runtimeArchiveSha256,report.builds[0].receiptSha256,report.builds[0].bindingIrFileSha256]);
			summary.originals[r]={tap: sha256(tapBytes),report: sha256(raw),verified: sha256(verified)};
			summary.routes.push({path,...f,browser: sha256(canonicalJson(report.browser)),result: report.node[0].result});observations[path]=handoff;
		}
	}
	const [a,b]=summary.routes;assert.equal(a.runtime,b.runtime);assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component,b.component);
	for(const r of summary.routes)
	{
		if(product!==corpusCandidate)
		{
			const scratch=await mkdtemp(join(tmpdir(),"lb-contract-installed-"));
			try
			{
				const load=p=>import(pathToFileURL(join(cwd,p)).href);
				const options={
					handoff: observations[r.path],scratch,load,route: r.path,facts: r
					, contractSuite: suite,contractCaller: caller
					, lock: JSON.parse(git("package-lock.json"))
				};
				r.named=replay?await replay(options):await runDependentConsumers(options);
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
		const t=r.named?.profiles["node-typescript"]??await runStrictNpmCaller(observations[r.path],cfg.name);
		assert.deepEqual([t.component,t.runtime,t.receiptSha256,t.declarationsSha256],[r.component,r.runtime,r.receipt,r.declarations]);r.typed=t;
	}
	return summary;
}
